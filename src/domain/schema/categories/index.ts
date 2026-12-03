import type { CategorySchema } from "../types";
import { capacitorSchema } from "./capacitor";
import { connectorSchema } from "./connector";
import { dcDcConverterSchema } from "./dcDcConverter";
import { imuSchema } from "./imu";
import { microcontrollerSchema } from "./microcontroller";
import { mosfetSchema } from "./mosfet";
import { motorSchema } from "./motor";

/**
 * Every built-in schema version. To publish a new version, add a new object
 * (keep the old one, do not edit it) and list it here.
 */
export const BUILTIN_SCHEMAS: readonly CategorySchema[] = [
  mosfetSchema,
  dcDcConverterSchema,
  microcontrollerSchema,
  imuSchema,
  capacitorSchema,
  connectorSchema,
  motorSchema
];
