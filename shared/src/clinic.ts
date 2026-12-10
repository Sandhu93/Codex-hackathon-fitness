import {
  booleanValue, enumeration, isoDateTime, kneeDegrees, level, number, object,
  patientCode, string, uuid,
} from './schema.ts';

export interface LoginBody { username: string; password: string; clinicCode?: string }
export interface ActivateClinicBody { clinicCode: string }
export interface CreatePatientBody { code: string }
export interface PatientParams { patientId: string }

export const roles = ['doctor', 'physio'] as const;
export type ClinicRole = typeof roles[number];

const clinicCode = string(1, 32, '^[A-Z0-9][A-Z0-9-]*$');
export const loginSchema = object({
  username: string(1, 120),
  password: string(1, 1024),
  clinicCode,
}, ['clinicCode']);
export const activateClinicSchema = object({ clinicCode });
export const createPatientSchema = object({ code: patientCode });
export const patientParamsSchema = object({ patientId: uuid });

const consentGivers = ['patient', 'parent_guardian'] as const;
const ageBands = ['adult', 'under_18'] as const;
const consentMethods = ['written', 'verbal', 'electronic'] as const;

export interface ConsentBody {
  giver: typeof consentGivers[number];
  ageBand: typeof ageBands[number];
  noticeVersion: string;
  language: string;
  consentedAt: string;
  method: typeof consentMethods[number];
}

export const consentSchema = object({
  giver: enumeration(consentGivers),
  ageBand: enumeration(ageBands),
  noticeVersion: string(1, 40),
  language: string(1, 64),
  consentedAt: isoDateTime,
  method: enumeration(consentMethods),
});

export interface LimitsBody {
  stimulationAllowed: boolean;
  kneeBendDegrees: number;
  legLiftsAllowed: boolean;
  pullTestAllowed: boolean;
  pulseDuringLiftsAllowed: boolean;
  topLevel: number;
  maxCurrentChannelAMa: number;
  maxCurrentChannelBMa: number;
  instructions?: string;
}

// The HTTP UI uses mA. Conversion to integral microamps is verified at the plan boundary.
const currentMa = number(0, 4_294_967.295);
export const limitsSchema = object({
  stimulationAllowed: booleanValue,
  kneeBendDegrees: kneeDegrees,
  legLiftsAllowed: booleanValue,
  pullTestAllowed: booleanValue,
  pulseDuringLiftsAllowed: booleanValue,
  topLevel: level,
  maxCurrentChannelAMa: currentMa,
  maxCurrentChannelBMa: currentMa,
  instructions: string(0, 4000),
}, ['instructions']);
