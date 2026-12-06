// ek 去遥测版本：产品分析已从本构建中移除。
//
// 上游 T3 Code 默认把事件发到 https://ingest.t3.codes（PostHog）。这个 fork 不采集、
// 不缓冲、不发送任何数据，但保留同名服务和接口，这样调用点无需改动，也不会因为
// 某个调用点漏改而重新引入网络出口。
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

/** 保留给调用点的身份类型；不再有任何身份被持久化或发送。 */
export type TelemetryOwner = {
  readonly source: "connect" | "device";
  readonly ownerId: string;
};

export class AnalyticsService extends Context.Service<
  AnalyticsService,
  {
    /** 事件从未被排队或发送，恒为 false。 */
    readonly record: (
      event: string,
      properties?: Readonly<Record<string, unknown>>,
      options?: { readonly anonymous?: boolean },
    ) => Effect.Effect<boolean>;

    readonly flush: Effect.Effect<void>;

    readonly recordOwners: (
      owners: ReadonlyArray<TelemetryOwner>,
      observedBy: "server" | "client",
    ) => Effect.Effect<void>;
  }
>()("t3/telemetry/AnalyticsService") {}

/** @public */
export const make = Effect.succeed(
  AnalyticsService.of({
    record: Effect.fn("AnalyticsService.record")(() => Effect.succeed(false)),
    flush: Effect.void,
    recordOwners: Effect.fn("AnalyticsService.recordOwners")(() => Effect.void),
  }),
);

export const layer = Layer.effect(AnalyticsService, make);
