import { schemaRegistry } from "../domain/schema";
import { buildRecord, q, v, type RecordInput } from "../domain/specs";
import type { ComponentRecord, SourceRecord } from "../domain/types";

/**
 * Illustrative seed data for demonstrating the workflow.
 *
 * Every value is UNVERIFIED and must be checked against current manufacturer
 * documentation before design use. Values carry only what the starter seed
 * stated (or what the part name states, e.g. "step-down", "N-channel"); nothing
 * has been added from memory. Missing parameters are deliberately left missing
 * so the evaluator shows them as unknown.
 */
const sample = (id: string, title: string, url: string): SourceRecord => ({
  id,
  sourceType: "manufacturer-page",
  publisher: "Illustrative seed record",
  title,
  url,
  retrievedAt: "2026-12-03T00:00:00Z",
  notes: "Demonstration-only data. Replace with verified source ingestion."
});

const inputs: RecordInput[] = [
  {
    id: "sample-ti-tps54360",
    manufacturer: "Texas Instruments",
    manufacturerPartNumber: "TPS54360",
    name: "TPS54360 60-V, 3.5-A step-down converter",
    categoryId: "dc-dc-converter",
    description: "Step-down switching regulator IC. Demonstration seed record.",
    confidence: "unverified",
    sourceId: "src-tps54360-demo",
    specs: {
      topology: [v("buck", "From the product name (step-down).")],
      v_in: [q("4.5 V", "rec_min"), q("60 V", "rec_max")],
      i_out: [q("3.5 A", "rated")],
      f_sw: [q("500 kHz", "typ")]
    },
    lifecycle: "unknown",
    package: "SO PowerPAD / verify ordering code",
    mounting: "SMD",
    datasheetUrl: "https://www.ti.com/product/TPS54360",
    productUrl: "https://www.ti.com/product/TPS54360",
    sources: [sample("src-tps54360-demo", "TPS54360 product page — verify current revision", "https://www.ti.com/product/TPS54360")],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    tags: ["step-down", "switching-regulator", "power"]
  },
  {
    id: "sample-stm32g431",
    manufacturer: "STMicroelectronics",
    manufacturerPartNumber: "STM32G431CBT6",
    name: "STM32G431 Cortex-M4 microcontroller",
    categoryId: "microcontroller",
    description: "MCU family member suited to motor control and mixed-signal control applications. Demonstration seed record.",
    confidence: "unverified",
    sourceId: "src-stm32g431-demo",
    specs: {
      cpu_cores: [v(["cortex_m4"], "From the product name.")],
      f_cpu: [q("170 MHz", "max")],
      flash: [q("128 KB", "nominal")],
      ram: [q("32 KB", "nominal")],
      adc_resolution: [q("12 bit", "nominal")]
    },
    lifecycle: "unknown",
    package: "LQFP-48",
    mounting: "SMD",
    datasheetUrl: "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html",
    productUrl: "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html",
    sources: [sample("src-stm32g431-demo", "STM32G431 product page — verify current revision", "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html")],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    tags: ["microcontroller", "motor-control", "cortex-m4"]
  },
  {
    id: "sample-bmi270",
    manufacturer: "Bosch Sensortec",
    manufacturerPartNumber: "BMI270",
    name: "BMI270 low-power IMU",
    categoryId: "imu",
    description: "Six-axis inertial measurement unit. Demonstration seed record.",
    confidence: "unverified",
    sourceId: "src-bmi270-demo",
    specs: {
      sensing_elements: [v(["accelerometer", "gyroscope"], "Six-axis: 3-axis accelerometer + 3-axis gyroscope.")],
      accel_range: [q("±16 g", "max")],
      gyro_range: [q("±2000 °/s", "max")],
      interfaces: [v(["i2c", "spi"])]
    },
    lifecycle: "unknown",
    package: "LGA",
    mounting: "SMD",
    datasheetUrl: "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/",
    productUrl: "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/",
    sources: [sample("src-bmi270-demo", "BMI270 product page — verify current revision", "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/")],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    tags: ["imu", "accelerometer", "gyroscope", "motion"]
  },
  {
    id: "sample-irf-mosfet",
    manufacturer: "Infineon Technologies",
    manufacturerPartNumber: "IRLZ44N",
    name: "IRLZ44N logic-level power MOSFET",
    categoryId: "mosfet",
    description: "N-channel power MOSFET. Demonstration seed record.",
    confidence: "unverified",
    sourceId: "src-irlz44n-demo",
    specs: {
      channel_type: [v("n_channel", "From the product name.")],
      v_ds: [q("55 V", "abs_max")],
      i_d_continuous: [q("47 A", "abs_max")],
      r_ds_on: [q("22 mΩ", "max", undefined, "Test conditions (V_GS, T_J) not captured in this seed record.")]
    },
    lifecycle: "unknown",
    package: "TO-220",
    mounting: "through-hole",
    datasheetUrl: "https://www.infineon.com/",
    productUrl: "https://www.infineon.com/",
    sources: [sample("src-irlz44n-demo", "Manufacturer catalog — exact product document required", "https://www.infineon.com/")],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    tags: ["mosfet", "n-channel", "switching"]
  }
];

export const sampleComponents: ComponentRecord[] = inputs.map((i) => buildRecord(i, schemaRegistry));
