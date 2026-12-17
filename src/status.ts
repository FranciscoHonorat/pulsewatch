export type IdleStatus = { readonly state: "idle" };
export type UpStatus = {
  readonly state: "up";
  readonly latencyMs: number;
  readonly checkedAt: string;
};
export type DownStatus = {
  readonly state: "down";
  readonly reason: string;
  readonly checkedAt: string;
};

export type CheckStatus = IdleStatus | UpStatus | DownStatus;

export function createIdleStatus(): IdleStatus {
  return { state: "idle" };
}

export function createUpStatus(latencyMs: number, checkedAt: string): UpStatus {
  if (!Number.isFinite(latencyMs) || latencyMs < 0) {
    throw new Error("Invalid latency: must be a non-negative finite number");
  }
  return { state: "up", latencyMs, checkedAt };
}

export function createDownStatus(reason: string, checkedAt: string): DownStatus {
  if (reason.trim() === "") {
    throw new Error("Invalid reason value");
  }
  return { state: "down", reason, checkedAt };
}
