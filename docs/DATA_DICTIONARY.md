# Component data dictionary

This is a starting taxonomy, not an exhaustive fixed list. Category schemas should be versioned and extendable.

## Top-level families and category examples

| Family | Categories / examples |
|---|---|
| Semiconductors | Diodes, rectifiers, BJTs, MOSFETs, IGBTs, SiC, GaN, op-amps, comparators, logic, ADC, DAC, clock ICs, memory, processors, interface ICs |
| Power conversion | Buck, boost, buck-boost, LDO, isolated DC-DC, AC-DC, PMIC, battery charger, inverter, gate driver, power module |
| Embedded computing | MCU, MPU, SBC, FPGA, CPLD, DSP, SoC, SOM, development board |
| Passive components | Resistors, capacitors, inductors, ferrites, transformers, crystals, oscillators, filters |
| Sensors | IMU, accelerometer, gyroscope, magnetometer, GNSS, pressure, temperature, humidity, optical, proximity, current, voltage, force, load cell, encoder |
| RF / wireless | Antennas, RF front ends, transceivers, Wi-Fi, Bluetooth, cellular, LoRa, UWB, GNSS modules |
| Interconnect | Board-to-board, wire-to-board, wire-to-wire, circular, coaxial, terminal blocks, sockets, headers, cable assemblies |
| Protection | TVS, ESD, fuse, breaker, resettable fuse, surge protection, reverse polarity, ideal diode, isolation |
| Electromechanical | Motors, servos, solenoids, relays, contactors, fans, pumps, actuators, switches, encoders |
| Display / optoelectronics | LEDs, laser diodes, photodiodes, displays, camera modules, optical sensors |
| Thermal | Heat sinks, thermal interface materials, fans, heat pipes, enclosures |
| Test / measurement | Oscilloscopes, probes, DMMs, power supplies, electronic loads, logic analyzers, calibration accessories |
| PCB / materials | Laminates, prepregs, copper, solder, coatings, adhesives, thermal substrates |

## Category-specific fields: examples

### MOSFET
- Channel type, VDS rating, VGS absolute maximum, recommended gate drive.
- RDS(on) with VGS and temperature condition.
- ID continuous and pulsed with case/ambient conditions.
- Total gate charge, input/output/reverse-transfer capacitance.
- Switching times with test circuit conditions.
- SOA curves, avalanche rating, body diode behavior.
- Package, thermal resistance, mounting and PCB copper assumptions.

### DC-DC converter
- Topology, VIN recommended range, VIN absolute maximum.
- VOUT range, output current, peak current limit.
- Switching frequency range and synchronization.
- Efficiency curves by VIN/VOUT/load.
- Quiescent current, shutdown current, startup behavior.
- Control mode, compensation requirements, stability guidance.
- External inductor/capacitor requirements, ripple, transient response.
- Thermal resistance and package limits.

### Microcontroller
- CPU architecture/core, clock range, memory, package.
- Supply and I/O voltage ranges, pin count, GPIO count.
- ADC/DAC resolution and ENOB where available.
- Timers, PWM, capture/compare, DMA.
- UART, SPI, I2C, CAN, USB, Ethernet, etc.
- Boot/security features, debug interface, operating temperature.
- Errata, silicon revision, toolchain and software ecosystem.

### Sensor / IMU
- Measured axes and ranges.
- Noise density, sensitivity, bias stability, drift, bandwidth.
- Output data rate, filter configuration, latency.
- Resolution, accuracy, nonlinearity, cross-axis sensitivity.
- Interface, address options, synchronization.
- Calibration requirements and environmental limits.

### Connector
- Series, gender, positions, pitch, orientation.
- Mating part, wire gauge, contact plating.
- Current per contact and derating curves.
- Voltage rating, contact resistance, insulation resistance.
- Insertion/withdrawal cycles, vibration, sealing, temperature.
- PCB footprint, keepouts, mounting details.

## Universal metadata

- Manufacturer canonical identity and aliases.
- MPN and ordering suffix interpretation.
- Package / mechanical variant.
- Lifecycle and lifecycle evidence.
- Operating temperature.
- Compliance / certifications and scope.
- Datasheet and document revisions.
- Source facts, page/table location, retrieval timestamp.
- Distributor offers with region/currency/time observed.
- Data completeness and confidence.
- Alternate / replacement / mating / companion relationships.

## Unit policy

Use a unit-aware library in the backend. Store canonical SI values for arithmetic, while preserving source display values. Never compare values with different dimensions. For example, `mA` and `A` can be converted; `mAh` and `A` cannot be compared without a time basis. Track frequency, energy, power, charge, force, torque, temperature, and logarithmic units carefully.

## Qualifier policy

Do not flatten these into one number:
- minimum guaranteed;
- typical;
- maximum guaranteed;
- absolute maximum;
- recommended operating range;
- peak / pulsed;
- continuous;
- characterized only.

Record test conditions for every value where they matter.
