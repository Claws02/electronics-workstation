/**
 * Reference architectures: how a class of product is commonly built.
 *
 * These are general engineering patterns written from common practice, NOT
 * teardowns of specific commercial products and NOT verified designs. They exist
 * to help a user see the usual subsystems, decisions, and pitfalls before
 * choosing parts. "Examples to study" name real open-source projects whose
 * designs are public; always read the project's own documentation.
 */

export interface Approach {
  name: string;
  /** When this approach is usually the right call, and what it costs. */
  whenToUse: string;
}

export interface Subsystem {
  id: string;
  name: string;
  /** What the block does in the product, in plain language. */
  role: string;
  /** Category schema id when the catalog covers it; undefined otherwise. */
  categoryId?: string;
  /** Keywords for an external distributor search when the catalog has no parts. */
  searchTerm: string;
  /** The questions that decide which part fits. */
  decisions: readonly string[];
  approaches?: readonly Approach[];
  /** Marks the subsystem that the power-rail wizard can size. */
  sizedByPowerRailWizard?: boolean;
}

export interface ReferenceArchitecture {
  id: string;
  name: string;
  summary: string;
  /** Lower-case keywords and phrases used to match a free-text product idea. */
  keywords: readonly string[];
  subsystems: readonly Subsystem[];
  designNotes: readonly string[];
  safetyNotes: readonly string[];
  examplesToStudy: readonly { name: string; what: string }[];
}

const decouplingCaps: Subsystem = {
  id: "decoupling",
  name: "Decoupling & bulk capacitors",
  role: "Keep supply rails stable: small ceramics at every IC power pin, bulk capacitance where current steps happen.",
  categoryId: "capacitor",
  searchTerm: "ceramic capacitor X7R",
  decisions: [
    "Working voltage vs rated voltage (with derating)",
    "Effective capacitance at your DC bias, not just the nominal value",
    "Ripple current and ESR for bulk/input capacitors"
  ]
};

export const REFERENCE_ARCHITECTURES: readonly ReferenceArchitecture[] = [
  {
    id: "multirotor-drone",
    name: "Multirotor drone",
    summary:
      "A battery-powered aircraft with 4+ motors, each run by an electronic speed controller (ESC). A flight controller fuses IMU data to stabilise it. Regulators supply the electronics, and radios handle control and telemetry.",
    keywords: ["drone", "quadcopter", "quad", "multirotor", "uav", "fpv", "hexacopter", "octocopter", "aircraft", "flying", "fly", "propeller", "flight controller", "autopilot"],
    subsystems: [
      {
        id: "flight-controller",
        name: "Flight controller MCU",
        role: "Runs the stabilisation loop, reads sensors and the radio receiver, and outputs motor commands.",
        categoryId: "microcontroller",
        searchTerm: "STM32 microcontroller",
        decisions: ["Loop rate and floating-point needs", "Number of timers/PWM outputs and UARTs", "Firmware ecosystem support (PX4, ArduPilot, Betaflight)"],
        approaches: [
          { name: "Off-the-shelf flight controller", whenToUse: "Fastest and most reliable path. Choose a board supported by the firmware you plan to run." },
          { name: "Custom board", whenToUse: "When size, integration, or a custom payload justifies the layout and firmware-porting effort." }
        ]
      },
      {
        id: "imu",
        name: "Inertial sensors (IMU)",
        role: "Measures rotation rate and acceleration for attitude estimation.",
        categoryId: "imu",
        searchTerm: "6-axis IMU gyroscope accelerometer",
        decisions: ["Gyro noise and range (fast flips need ±2000 °/s)", "Vibration sensitivity and soft-mounting", "Driver support in your firmware"]
      },
      {
        id: "power-rail",
        name: "Electronics power rail (BEC)",
        role: "Converts the flight battery voltage to 5 V / 3.3 V for the controller, receiver, camera and payload.",
        categoryId: "dc-dc-converter",
        searchTerm: "buck converter 5V",
        decisions: ["Battery cell count sets the input range", "Total accessory current plus margin", "Switching noise near video and RF systems"],
        sizedByPowerRailWizard: true
      },
      {
        id: "esc",
        name: "Motor drive (ESC power stage)",
        role: "Commutates each brushless motor. Switches high current from the battery through MOSFET half-bridges.",
        categoryId: "mosfet",
        searchTerm: "N-channel MOSFET 40V low RDS(on)",
        decisions: ["Voltage rating vs battery max plus switching spikes", "Conduction loss (RDS(on)) at full throttle current", "Thermal path and airflow"],
        approaches: [
          { name: "Buy ESCs", whenToUse: "Almost always. Mature, cheap, and well tested with open firmware." },
          { name: "Design an ESC", whenToUse: "Learning projects or integrated airframes. Expect careful layout, gate-drive, and thermal work." }
        ]
      },
      {
        id: "motors",
        name: "Motors",
        role: "Brushless outrunner motors that, with the propellers, produce thrust.",
        categoryId: "motor",
        searchTerm: "brushless outrunner motor",
        decisions: ["KV matched to battery voltage and propeller size", "Thrust-to-weight target (often ~2:1 or more)", "Continuous current vs ESC rating"]
      },
      {
        id: "power-connectors",
        name: "Battery & power connectors",
        role: "Carry full battery current between pack, power distribution, and ESCs.",
        categoryId: "connector",
        searchTerm: "high current battery connector",
        decisions: ["Continuous and burst current", "Vibration-proof mating", "Matching your battery's connector"]
      },
      { ...decouplingCaps, id: "esc-bulk-cap", name: "Bulk capacitor at power input", role: "Absorbs voltage spikes caused by ESC switching and long battery leads." },
      {
        id: "radio",
        name: "Control & telemetry radios",
        role: "Receives pilot commands and sends telemetry or video back.",
        searchTerm: "RC receiver ELRS module",
        decisions: ["Range and latency", "Protocol compatibility with your transmitter", "Antenna placement away from carbon frames and power wiring"]
      },
      {
        id: "battery",
        name: "Flight battery",
        role: "Lithium-polymer pack sized for flight time and current draw.",
        searchTerm: "LiPo battery pack",
        decisions: ["Cell count (voltage) and capacity (flight time)", "C-rating vs peak current", "Weight budget"]
      }
    ],
    designNotes: [
      "Size from the motors and props backwards: thrust → current → ESC rating → battery C-rating → wiring.",
      "Keep high-current loops short and twisted; voltage spikes from long battery leads can kill ESCs.",
      "Soft-mount the IMU or flight controller. Vibration is the most common cause of poor flight performance."
    ],
    safetyNotes: [
      "LiPo packs can catch fire if punctured, over-discharged, or charged incorrectly. Use a balance charger and fireproof storage.",
      "Spinning propellers cause serious injuries. Remove props when working on the bench.",
      "Check local aviation rules before flying (for example, FAA registration and Part 107 for commercial use in the US)."
    ],
    examplesToStudy: [
      { name: "PX4 and ArduPilot", what: "Open-source autopilot firmware with documented supported hardware" },
      { name: "Pixhawk", what: "Open flight-controller hardware standard" },
      { name: "AM32 / Bluejay", what: "Open-source ESC firmware" }
    ]
  },
  {
    id: "iot-sensor-node",
    name: "Battery-powered IoT sensor node",
    summary:
      "A small wireless device that wakes up, measures something, sends it over a radio, and sleeps. Battery life is set by sleep current and how often it transmits.",
    keywords: ["iot", "sensor", "wireless sensor", "battery powered", "low power", "monitor", "monitoring", "weather station", "soil", "moisture", "temperature", "humidity", "tracker", "lora", "ble", "bluetooth", "wifi", "zigbee", "thread", "logger", "remote"],
    subsystems: [
      {
        id: "mcu-radio",
        name: "MCU with radio",
        role: "Reads sensors, runs the application, and handles the wireless link. Often one chip with an integrated radio.",
        categoryId: "microcontroller",
        searchTerm: "wireless microcontroller BLE",
        decisions: ["Radio protocol (BLE, Wi-Fi, LoRa, Thread) vs range and power", "Deep-sleep current with an RTC running", "Pre-certified module vs chip-down design"],
        approaches: [
          { name: "Pre-certified radio module", whenToUse: "Default for low volume. Avoids RF layout and most of the radio certification effort." },
          { name: "Chip-down radio", whenToUse: "High volume or tight size limits, when you can afford RF design and certification." }
        ]
      },
      {
        id: "sensor",
        name: "Sensors",
        role: "Measure the quantity you care about (environment, soil, motion, etc.). For motion sensing, see the IMU category in Find parts.",
        searchTerm: "low power sensor I2C",
        decisions: ["Accuracy you actually need", "Sleep/standby current", "Interface (I²C/SPI) and supply voltage"]
      },
      {
        id: "power-rail",
        name: "Regulator",
        role: "Turns the battery voltage into a stable rail for the MCU and sensors.",
        categoryId: "dc-dc-converter",
        searchTerm: "low quiescent current buck-boost",
        decisions: ["Quiescent current (dominant at sleep)", "Battery voltage range vs rail voltage", "Whether an LDO is enough"],
        sizedByPowerRailWizard: true
      },
      {
        id: "battery",
        name: "Battery & charging",
        role: "Primary cells (coin, AA) or a rechargeable cell with a charger IC.",
        searchTerm: "Li-ion charger IC",
        decisions: ["Energy budget: average current × lifetime", "Temperature range (cold kills capacity)", "Rechargeable vs replaceable"]
      },
      {
        id: "antenna",
        name: "Antenna",
        role: "Radiates the RF signal. Its placement and ground plane matter as much as the part itself.",
        searchTerm: "2.4 GHz chip antenna",
        decisions: ["Band and size", "Keep-out area and ground plane", "Enclosure material"]
      },
      decouplingCaps,
      {
        id: "connectors",
        name: "Connectors",
        role: "Battery, sensor probe, and programming connections.",
        categoryId: "connector",
        searchTerm: "JST connector",
        decisions: ["Outdoor sealing (IP rating) if exposed", "Polarisation so batteries can't be reversed", "Mating cycles"]
      }
    ],
    designNotes: [
      "Write an energy budget first: sleep current × sleep time + active current × active time. It decides almost every part choice.",
      "Pull-up resistors and always-on sensors often dominate sleep current. Measure, don't assume.",
      "Wireless range in an enclosure is often half of the free-air figure; test early."
    ],
    safetyNotes: ["Lithium cells need protection against over-charge, over-discharge, and short circuit."],
    examplesToStudy: [
      { name: "ESPHome", what: "Open-source firmware framework for ESP32-based sensor devices" },
      { name: "Zephyr RTOS", what: "Open-source RTOS with low-power wireless samples across many MCUs" }
    ]
  },
  {
    id: "bldc-motor-controller",
    name: "Brushless (BLDC) motor controller",
    summary:
      "Drives a brushless motor from a DC supply. An MCU runs commutation or field-oriented control (FOC), a gate driver switches a three-phase MOSFET bridge, and current sensing closes the loop.",
    keywords: ["motor controller", "motor driver", "bldc", "brushless", "esc", "foc", "servo", "robot", "robotics", "actuator", "e-bike", "ebike", "scooter", "wheel", "drive", "rover", "cnc"],
    subsystems: [
      {
        id: "control-mcu",
        name: "Control MCU",
        role: "Runs commutation/FOC, reads current and position sensors, and handles commands.",
        categoryId: "microcontroller",
        searchTerm: "motor control microcontroller",
        decisions: ["Advanced timers with complementary PWM and dead time", "Fast ADCs synchronised to PWM", "Floating-point for FOC math"]
      },
      {
        id: "power-stage",
        name: "Three-phase MOSFET bridge",
        role: "Six MOSFETs switch motor current. Most losses and heat appear here.",
        categoryId: "mosfet",
        searchTerm: "N-channel MOSFET 60V",
        decisions: ["V_DS rating vs supply plus regenerative and switching spikes", "RDS(on) at the hot junction temperature", "Gate charge vs gate-driver strength and PWM frequency"]
      },
      {
        id: "gate-driver",
        name: "Gate driver",
        role: "Level-shifts and amplifies MCU signals to switch the MOSFET gates quickly.",
        searchTerm: "three phase gate driver",
        decisions: ["Bootstrap vs isolated supply", "Drive current vs MOSFET gate charge", "Built-in protection (desaturation, under-voltage lockout)"]
      },
      {
        id: "motor",
        name: "Motor",
        role: "The brushless motor being driven.",
        categoryId: "motor",
        searchTerm: "BLDC motor hall sensor",
        decisions: ["Torque and speed at your supply voltage", "Sensored (Hall/encoder) or sensorless", "Continuous current vs controller rating"]
      },
      { ...decouplingCaps, id: "dc-bus-caps", name: "DC bus capacitors", role: "Supply the bridge's ripple current and absorb regenerative energy.", searchTerm: "low ESR electrolytic capacitor" },
      {
        id: "logic-rail",
        name: "Logic supply",
        role: "Steps the motor supply down for the MCU, gate driver, and sensors.",
        categoryId: "dc-dc-converter",
        searchTerm: "buck converter 60V input",
        decisions: ["Input range covering the motor supply including spikes", "Gate driver supply current", "Noise near current-sense amplifiers"],
        sizedByPowerRailWizard: true
      },
      {
        id: "power-connectors",
        name: "Power & phase connectors",
        role: "Carry supply and motor phase currents.",
        categoryId: "connector",
        searchTerm: "high current terminal block",
        decisions: ["Continuous current per contact with derating", "Wire gauge", "Locking under vibration"]
      }
    ],
    designNotes: [
      "Plan the thermal path first: MOSFET losses ≈ I²·RDS(on)(hot) plus switching losses.",
      "Lay out the power loop (MOSFETs plus bus capacitors) as tight as possible to limit ringing.",
      "Shoot-through protection and dead time are mandatory. Test with current limiting on the bench supply."
    ],
    safetyNotes: [
      "High currents can overheat wiring and cause burns. Fuse the supply.",
      "Regenerative braking can push bus voltage above the supply. Make sure something absorbs it (a battery, a brake resistor, or clamping)."
    ],
    examplesToStudy: [
      { name: "VESC", what: "Open-source motor controller hardware and firmware" },
      { name: "SimpleFOC", what: "Open-source field-oriented control library and driver boards" }
    ]
  },
  {
    id: "usb-c-gadget",
    name: "USB-C powered / rechargeable gadget",
    summary:
      "A handheld or desktop device powered from USB-C, optionally charging an internal Li-ion cell, with an MCU running the product's function.",
    keywords: ["usb", "usb-c", "usb c", "rechargeable", "handheld", "gadget", "wearable", "portable", "keyboard", "controller", "remote", "toy", "desk", "macropad", "badge"],
    subsystems: [
      {
        id: "usb-connector",
        name: "USB-C receptacle",
        role: "Power and data input. Needs the correct CC-pin resistors to receive 5 V from a USB-C source.",
        categoryId: "connector",
        searchTerm: "USB-C receptacle 16 pin",
        decisions: ["Power-only vs USB 2.0 data pins", "Mid-mount vs top-mount for enclosure height", "Mechanical strength (through-hole shell tabs)"]
      },
      {
        id: "charger",
        name: "Battery charger & power path",
        role: "Charges the cell from USB and runs the device while charging.",
        searchTerm: "Li-ion charger power path",
        decisions: ["Charge current vs cell capacity", "Power-path (run while charging) needed?", "Thermal regulation"]
      },
      {
        id: "power-rail",
        name: "System regulator",
        role: "Produces a stable rail (often 3.3 V) from USB or the battery.",
        categoryId: "dc-dc-converter",
        searchTerm: "buck-boost 3.3V",
        decisions: ["Battery range spans 3.3 V? Then you need buck-boost, or accept an LDO's dropout", "Quiescent current for standby", "Load current peaks (radio, LEDs, motors)"],
        sizedByPowerRailWizard: true
      },
      {
        id: "mcu",
        name: "Microcontroller",
        role: "Runs the product logic, often with native USB.",
        categoryId: "microcontroller",
        searchTerm: "microcontroller native USB",
        decisions: ["Native USB device support", "Low-power modes", "Toolchain and community examples"]
      },
      {
        id: "esd",
        name: "ESD protection",
        role: "Protects data and CC lines at the exposed connector from static discharge.",
        searchTerm: "USB ESD protection TVS",
        decisions: ["Low capacitance for data lines", "Placement right at the connector"]
      },
      decouplingCaps
    ],
    designNotes: [
      "USB-C sinks need 5.1 kΩ pull-downs on both CC pins to receive power from a C-to-C cable. A common, costly mistake.",
      "A single Li-ion cell (about 3.0–4.2 V) spans 3.3 V. Decide early between a buck-boost and an LDO with a higher cut-off.",
      "Put ESD protection and the connector at the board edge with short, direct traces."
    ],
    safetyNotes: ["Use a protected Li-ion cell or a protection IC, and respect the cell's charge temperature limits."],
    examplesToStudy: [
      { name: "Raspberry Pi Pico", what: "Published design files for a small USB microcontroller board" },
      { name: "Adafruit and SparkFun boards", what: "Open-source hardware with published schematics and layouts" }
    ]
  },
  {
    id: "led-controller",
    name: "LED lighting controller",
    summary:
      "Controls LED strips or high-power LEDs: an MCU (often Wi-Fi) drives addressable strips directly, or dims analog strips/LEDs through MOSFETs or constant-current drivers.",
    keywords: ["led", "leds", "lighting", "light", "lamp", "strip", "neopixel", "ws2812", "rgb", "dimmer", "grow light", "flashlight", "torch", "display"],
    subsystems: [
      {
        id: "mcu",
        name: "Controller MCU",
        role: "Generates PWM or addressable-LED data and handles the app or network control.",
        categoryId: "microcontroller",
        searchTerm: "Wi-Fi microcontroller",
        decisions: ["Wi-Fi/BLE needed?", "Timing peripherals for addressable LEDs", "Existing firmware such as WLED"]
      },
      {
        id: "switching",
        name: "PWM switching MOSFETs",
        role: "Switch analog LED strip channels on and off at PWM frequency.",
        categoryId: "mosfet",
        searchTerm: "logic level N-channel MOSFET",
        decisions: ["Logic-level gate (fully on at 3.3 V)", "Channel current and RDS(on) heating", "Package and thermal pad"]
      },
      {
        id: "power-rail",
        name: "Logic regulator",
        role: "Steps the 12/24 V LED supply down to 5 V / 3.3 V for the controller.",
        categoryId: "dc-dc-converter",
        searchTerm: "buck converter 24V to 5V",
        decisions: ["LED supply voltage range", "Controller current", "Efficiency (linear regulators get hot at 24 V)"],
        sizedByPowerRailWizard: true
      },
      {
        id: "power-input",
        name: "Power input & output terminals",
        role: "Bring in the LED supply and connect the strip runs.",
        categoryId: "connector",
        searchTerm: "screw terminal block 5.08mm",
        decisions: ["Total current with derating", "Wire size", "Screw vs spring terminals"]
      },
      decouplingCaps
    ],
    designNotes: [
      "Long strips need power injection: voltage drop along thin copper causes color shift and dimming at the far end.",
      "Addressable LEDs at 5 V usually need a 3.3 V → 5 V level shifter on the data line.",
      "Budget roughly 60 mA per addressable RGB LED at full white when sizing the supply (check your LED's datasheet)."
    ],
    safetyNotes: ["Size wires and fuse for the full LED current. High-current low-voltage wiring can still start fires."],
    examplesToStudy: [{ name: "WLED", what: "Open-source firmware for ESP32/ESP8266 LED controllers" }]
  },
  {
    id: "smart-relay",
    name: "Smart relay / mains switch",
    summary:
      "A connected switch that turns a mains-powered load on and off: an MCU with Wi-Fi drives a relay, and an isolated AC-DC converter powers the electronics.",
    keywords: ["relay", "smart plug", "smart switch", "mains", "ac", "120v", "230v", "240v", "outlet", "garage", "door opener", "home automation", "switch", "appliance", "heater", "pump"],
    subsystems: [
      {
        id: "mcu",
        name: "Wi-Fi MCU",
        role: "Handles the network and app, and drives the relay.",
        categoryId: "microcontroller",
        searchTerm: "Wi-Fi microcontroller module",
        decisions: ["Pre-certified module", "Firmware ecosystem (ESPHome, Tasmota)", "OTA update support"]
      },
      {
        id: "relay",
        name: "Relay",
        role: "Isolates and switches the mains load.",
        searchTerm: "power relay 10A 250VAC",
        decisions: ["Contact rating for your load type (motors/inductive loads need margin)", "Coil voltage and current", "Safety approvals (UL/VDE)"]
      },
      {
        id: "relay-driver",
        name: "Relay coil driver",
        role: "A transistor or MOSFET that lets the MCU energise the relay coil, plus a flyback diode.",
        categoryId: "mosfet",
        searchTerm: "logic level N-channel MOSFET SOT-23",
        decisions: ["Logic-level gate", "Coil current", "Flyback diode across the coil"]
      },
      {
        id: "ac-dc",
        name: "Isolated AC-DC supply",
        role: "Powers the low-voltage electronics from mains with safety isolation.",
        searchTerm: "AC-DC converter module 5V certified",
        decisions: ["Use a certified module", "Output current", "Isolation rating and standby power"]
      },
      {
        id: "terminals",
        name: "Mains terminals",
        role: "Connect line, neutral, and load wiring.",
        categoryId: "connector",
        searchTerm: "terminal block 300V 10A",
        decisions: ["Voltage and current rating with derating", "Creepage/clearance and safety approvals", "Wire size"]
      },
      {
        id: "protection",
        name: "Fuse & surge protection",
        role: "Limits damage under faults and mains surges.",
        searchTerm: "fuse MOV varistor",
        decisions: ["Fuse rating and breaking capacity", "MOV voltage rating for your mains"]
      }
    ],
    designNotes: [
      "Keep a clear isolation gap (creepage and clearance) between mains and low-voltage circuitry. Routing slots are common.",
      "Prefer certified AC-DC modules over discrete offline supplies for low volumes."
    ],
    safetyNotes: [
      "Mains voltage can kill. Only work on mains circuits if you are qualified, with the circuit de-energised.",
      "Products connected to mains generally need safety certification (e.g., UL/CSA in North America, CE in Europe) before sale.",
      "Consider retrofitting a certified commercial smart plug with open firmware rather than designing mains hardware."
    ],
    examplesToStudy: [
      { name: "Tasmota", what: "Open-source firmware for commercial ESP-based smart plugs and relays" },
      { name: "ESPHome", what: "Open-source firmware framework with many relay device examples" }
    ]
  }
];

export function getArchitecture(id: string | undefined): ReferenceArchitecture | undefined {
  return REFERENCE_ARCHITECTURES.find((a) => a.id === id);
}

/** A reference design's name, or its id when this version doesn't know it. */
export function architectureLabel(id: string): string {
  return getArchitecture(id)?.name ?? id;
}
