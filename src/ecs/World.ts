import { Entity, EntityManager } from "./Entity.js";
import { ComponentConstructor, ComponentPool } from "./Component.js";

type Constructor = ComponentConstructor<object>;
type QueryOptions = { without?: readonly Constructor[] };

type Instances<T extends readonly Constructor[]> = {
  [K in keyof T]: InstanceType<T[K]>;
};

type SynchronousResult<T> = T extends PromiseLike<unknown> ? never : T;

function getComponentType<T extends object>(component: T): ComponentConstructor<T> {
  const type: unknown = Object.getPrototypeOf(component)?.constructor;
  if (typeof type !== "function")
    throw new TypeError("component must have a constructor on its prototype");
  return type as ComponentConstructor<T>;
}

export interface WorldStats {
  readonly entityCount: number;
  readonly componentCount: number;
  readonly componentTypeCount: number;
}

export class World {
  static readonly BREAK = Symbol("World.BREAK");

  private readonly entities = new EntityManager();
  private readonly pools = new Map<Function, ComponentPool<any>>();
  private isIterating = false;

  /** Snapshot of live entities, attached components and nonempty component types. */
  get stats(): WorldStats {
    let componentCount = 0;
    let componentTypeCount = 0;
    for (const pool of this.pools.values()) {
      componentCount += pool.components.length;
      if (pool.components.length > 0) componentTypeCount++;
    }
    return { entityCount: this.entities.count, componentCount, componentTypeCount };
  }

  create(...components: object[]): Entity {
    this.throwIfIterating();

    const e = this.entities.create();

    for (const c of components) {
      try {
        this.add(e, c);
      } catch (error) {
        this.destroy(e);
        throw error;
      }
    }

    return e;
  }

  isAlive(e: Entity): boolean {
    return this.entities.isAlive(e);
  }

  destroy(e: Entity): void {
    this.throwIfIterating();
    if (!this.entities.isAlive(e)) return;
    this.entities.destroy(e);
    for (const pool of this.pools.values()) {
      pool.remove(e);
    }
  }

  private getOrCreatePool<T>(type: ComponentConstructor<T>): ComponentPool<T> {
    let pool = this.pools.get(type);

    if (!pool) {
      pool = new ComponentPool<T>();
      this.pools.set(type, pool);
    }

    return pool;
  }

  add<T extends object>(e: Entity, component: T): void {
    this.throwIfIterating();

    if (!this.entities.isAlive(e))
      throw new Error("attempted to add an entity that is not alive");

    const type = getComponentType(component);
    // Prototype lookup can run user code before add resumes.
    if (!this.entities.isAlive(e))
      throw new Error("attempted to add an entity that is not alive");

    this.getOrCreatePool(type).add(e, component);
  }

  get<T>(e: Entity, type: ComponentConstructor<T>): T | undefined {
    if (!this.entities.isAlive(e)) return undefined;
    return this.pools.get(type)?.get(e);
  }

  has(e: Entity, type: Constructor): boolean;
  has<T extends object>(e: Entity, component: T): boolean;
  has(e: Entity, componentOrType: object): boolean {
    if (!this.entities.isAlive(e)) return false;

    const type =
      typeof componentOrType === "function"
        ? componentOrType
        : getComponentType(componentOrType);
    return this.pools.get(type)?.has(e) ?? false;
  }

  remove<T extends object>(e: Entity, component: T): void {
    this.throwIfIterating();
    if (!this.entities.isAlive(e))
      throw new Error("attempted to modify a dead entity");
    const type = getComponentType(component);
    if (!this.entities.isAlive(e))
      throw new Error("attempted to modify a dead entity");
    this.pools.get(type)?.remove(e);
  }

  private throwIfIterating(): void {
    if (this.isIterating)
      throw new Error("cannot use this method while iteration is in progress");
  }

  /** Collects a snapshot of matching entities with their component references in query order. */
  query<const T extends readonly [Constructor, ...Constructor[]]>(
    types: T,
    options?: QueryOptions,
  ): [Entity, ...Instances<T>][] {
    const matches: [Entity, ...Instances<T>][] = [];
    this.visitMatches(types, (row) => {
      matches.push([...row]);
    }, options);
    return matches;
  }

  /** Runs the callback synchronously for each match. Return World.BREAK to stop. */
  each<const T extends readonly [Constructor, ...Constructor[]], Result = unknown>(
    types: T,
    callback: (
      entity: Entity,
      ...components: Instances<T>
    ) => Result & SynchronousResult<Result>,
    options?: QueryOptions,
  ): void {
    this.visitMatches(types, (row) => {
      const result = callback(...row);
      if (result === World.BREAK) return World.BREAK;

      const thenable = result as { then?: unknown } | null | undefined;
      if (typeof thenable?.then === "function") {
        // Report the invalid result even if the promise has already rejected.
        void Promise.resolve(result).catch(() => {});
        throw new TypeError("World.each callbacks must be synchronous");
      }
    }, options);
  }

  private visitMatches<const T extends readonly [Constructor, ...Constructor[]]>(
    types: T,
    visit: (row: [Entity, ...Instances<T>]) => void | typeof World.BREAK,
    options?: QueryOptions,
  ): void {
    this.throwIfIterating();
    this.isIterating = true;

    try {
      const requiredPools: ComponentPool<object>[] = [];
      let smallestPool: ComponentPool<object> | undefined;

      for (const type of types) {
        const pool = this.pools.get(type);
        if (!pool || pool.entities.length === 0) return;

        requiredPools.push(pool);
        if (
          !smallestPool ||
          pool.entities.length <= smallestPool.entities.length
        ) {
          smallestPool = pool;
        }
      }

      if (!smallestPool) return;
      const excludedPools: ComponentPool<object>[] = [];
      for (const type of options?.without ?? []) {
        const pool = this.pools.get(type);
        if (pool) excludedPools.push(pool);
      }

      // Reuse the argument tuple during traversal. query copies it for each match.
      const row: object[] = [];
      candidates: for (let i = 0; i < smallestPool.entities.length; i++) {
        const entity = smallestPool.entities[i];
        for (const pool of excludedPools) {
          if (pool.has(entity)) continue candidates;
        }

        row[0] = entity;
        for (let j = 0; j < requiredPools.length; j++) {
          const pool = requiredPools[j];
          const component = pool === smallestPool ? pool.components[i] : pool.get(entity);
          if (component === undefined) continue candidates;
          row[j + 1] = component;
        }
        if (visit(row as [Entity, ...Instances<T>]) === World.BREAK) break;
      }
    } finally {
      this.isIterating = false;
    }
  }
}
