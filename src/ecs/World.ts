import { Entity, EntityManager } from "./Entity.js";
import { ComponentConstructor, ComponentPool } from "./Component.js";

type Constructor = ComponentConstructor<object>;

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

export class World {
  static readonly BREAK = Symbol("World.BREAK");

  private readonly entities = new EntityManager();
  private readonly pools = new Map<Function, ComponentPool<any>>();
  private isIterating = false;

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

  /** Runs the callback synchronously for each match. Return World.BREAK to stop. */
  each<const T extends readonly [Constructor, ...Constructor[]], Result = unknown>(
    types: T,
    callback: (
      entity: Entity,
      ...components: Instances<T>
    ) => Result & SynchronousResult<Result>,
    options?: { without?: readonly Constructor[] },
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
      const excludedPools = options?.without?.map((type) =>
        this.pools.get(type),
      );

      for (const entity of smallestPool.entities) {
        if (excludedPools?.some((pool) => pool?.has(entity))) continue;

        const components = requiredPools.map((pool) => pool.get(entity));
        if (components.some((component) => component === undefined)) continue;

        // The pools follow the same order as the constructor tuple.
        const result = callback(entity, ...(components as Instances<T>));
        if (result === World.BREAK) break;

        const thenable = result as { then?: unknown } | null | undefined;
        if (typeof thenable?.then === "function") {
          // Report the invalid result even if the promise has already rejected.
          void Promise.resolve(result).catch(() => {});
          throw new TypeError("World.each callbacks must be synchronous");
        }
      }
    } finally {
      this.isIterating = false;
    }
  }
}
