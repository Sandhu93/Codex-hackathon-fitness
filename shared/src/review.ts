import { booleanValue, integer, object, string } from "./schema.ts";

export interface NoteBody {
  text: string;
}

export const noteSchema = object({ text: string(1, 4000, "\\S") });

export interface FlagPolicyBody {
  painIncrease: number;
  highPain: number;
  noReportDays: number;
  minPulseRatioBps: number;
  flagStop: boolean;
  flagSwelling: boolean;
  flagSafety: boolean;
}

export const flagPolicySchema = object({
  painIncrease: integer(1, 10),
  highPain: integer(0, 9),
  noReportDays: integer(1, 365),
  minPulseRatioBps: integer(0, 10_000),
  flagStop: booleanValue,
  flagSwelling: booleanValue,
  flagSafety: booleanValue,
});

export const defaultFlagPolicy: Readonly<FlagPolicyBody> = Object.freeze({
  painIncrease: 2,
  highPain: 5,
  noReportDays: 7,
  minPulseRatioBps: 5_000,
  flagStop: true,
  flagSwelling: true,
  flagSafety: true,
});
