import type { ComponentRecord } from "../domain/types";

/**
 * Illustrative seed data for demonstrating the workflow.
 * Verify all values against current manufacturer documentation before design use.
 * These records are deliberately marked with sample provenance and must not be
 * represented as a production-verified catalog.
 */
const sampleSource = {
  sourceType: "manufacturer-page" as const,
  publisher: "Illustrative seed record",
  title: "Sample data — verify against current datasheet",
  retrievedAt: "2026-12-03T00:00:00Z",
  notes: "Demonstration-only data. Replace with verified source ingestion."
};

export const sampleComponents: ComponentRecord[] = [
  {
    id: "sample-ti-tps54360",
    manufacturer: "Texas Instruments",
    manufacturerPartNumber: "TPS54360",
    name: "TPS54360 60-V, 3.5-A step-down converter",
    family: "power",
    category: "Buck regulator",
    description: "Step-down switching regulator IC. Demonstration seed record.",
    specifications: {
      inputVoltageMin: { value: 4.5, unit: "V", confidence: "unverified", qualifier: "min" },
      inputVoltageMax: { value: 60, unit: "V", confidence: "unverified", qualifier: "max" },
      outputCurrent: { value: 3.5, unit: "A", confidence: "unverified", qualifier: "max" },
      switchingFrequency: { value: 500, unit: "kHz", confidence: "unverified", qualifier: "typ" }
    },
    lifecycle: "unknown",
    package: "SO PowerPAD / verify ordering code",
    mounting: "SMD",
    datasheetUrl: "https://www.ti.com/product/TPS54360",
    productUrl: "https://www.ti.com/product/TPS54360",
    sources: [{ id: "src-tps54360-demo", ...sampleSource, title: "TPS54360 product page — verify current revision", url: "https://www.ti.com/product/TPS54360" }],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    dataCompleteness: 35,
    tags: ["step-down", "switching-regulator", "power"]
  },
  {
    id: "sample-stm32g431",
    manufacturer: "STMicroelectronics",
    manufacturerPartNumber: "STM32G431CBT6",
    name: "STM32G431 Cortex-M4 microcontroller",
    family: "embedded-computing",
    category: "Microcontroller",
    description: "MCU family member suited to motor control and mixed-signal control applications. Demonstration seed record.",
    specifications: {
      coreClock: { value: 170, unit: "MHz", confidence: "unverified", qualifier: "max" },
      flash: { value: 128, unit: "kB", confidence: "unverified" },
      ram: { value: 32, unit: "kB", confidence: "unverified" },
      adcResolution: { value: 12, unit: "bit", confidence: "unverified" }
    },
    lifecycle: "unknown",
    package: "LQFP-48",
    mounting: "SMD",
    datasheetUrl: "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html",
    productUrl: "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html",
    sources: [{ id: "src-stm32g431-demo", ...sampleSource, title: "STM32G431 product page — verify current revision", url: "https://www.st.com/en/microcontrollers-microprocessors/stm32g431cb.html" }],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    dataCompleteness: 30,
    tags: ["microcontroller", "motor-control", "cortex-m4"]
  },
  {
    id: "sample-bmi270",
    manufacturer: "Bosch Sensortec",
    manufacturerPartNumber: "BMI270",
    name: "BMI270 low-power IMU",
    family: "sensor",
    category: "IMU",
    description: "Six-axis inertial measurement unit. Demonstration seed record.",
    specifications: {
      accelRange: { value: 16, unit: "g", confidence: "unverified" },
      gyroRange: { value: 2000, unit: "°/s", confidence: "unverified" },
      interfaceI2C: { value: true, confidence: "unverified" },
      interfaceSPI: { value: true, confidence: "unverified" }
    },
    lifecycle: "unknown",
    package: "LGA",
    mounting: "SMD",
    datasheetUrl: "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/",
    productUrl: "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/",
    sources: [{ id: "src-bmi270-demo", ...sampleSource, title: "BMI270 product page — verify current revision", url: "https://www.bosch-sensortec.com/products/motion-sensors/imus/bmi270/" }],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    dataCompleteness: 30,
    tags: ["imu", "accelerometer", "gyroscope", "motion"]
  },
  {
    id: "sample-irf-mosfet",
    manufacturer: "Infineon Technologies",
    manufacturerPartNumber: "IRLZ44N",
    name: "IRLZ44N logic-level power MOSFET",
    family: "semiconductor",
    category: "MOSFET",
    description: "N-channel power MOSFET. Demonstration seed record.",
    specifications: {
      drainSourceVoltage: { value: 55, unit: "V", confidence: "unverified", qualifier: "max" },
      continuousDrainCurrent: { value: 47, unit: "A", confidence: "unverified", qualifier: "max" },
      onResistance: { value: 0.022, unit: "ohm", confidence: "unverified", qualifier: "max", condition: "Verify specified VGS and temperature" }
    },
    lifecycle: "unknown",
    package: "TO-220",
    mounting: "through-hole",
    datasheetUrl: "https://www.infineon.com/",
    productUrl: "https://www.infineon.com/",
    sources: [{ id: "src-irlz44n-demo", ...sampleSource, title: "Manufacturer catalog — exact product document required", url: "https://www.infineon.com/" }],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    dataCompleteness: 20,
    tags: ["mosfet", "n-channel", "switching"]
  }
];
