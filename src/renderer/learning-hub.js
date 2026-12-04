(function () {
  'use strict';

  const QUIZ_STORAGE_KEY = 'quadruped_lab_theory_quiz_v1';

  const TRACKS = [
    { id: 'basics', label: '0. Start Here (Zero to First Circuit)' },
    { id: 'electronics', label: '1. Electronics & Motor Drivers' },
    { id: 'signals', label: '2. Signals, Logic & Protocols' },
    { id: 'firmware', label: '3. Embedded C++ & Architecture' },
    { id: 'mechanics', label: '4. Mechanics, Wiring & 3D Printing' },
    { id: 'robotics', label: '5. Sensors, Control & Quadrupeds' }
  ];

  const THEORY_ARTICLES = [
    // TRACK 0: ZERO TO FIRST CIRCUIT (basics)
    {
      id: 'robot_anatomy',
      track: 'basics',
      title: 'Anatomy of a Robot: Power, Brain, Senses & Muscles',
      formula: 'Battery/Regulator → MCU → Drivers → Actuators + Sensors',
      summary: 'Every robot—from a $5 line follower to a Boston Dynamics Spot—shares the exact same 4 subsystems.',
      body: '1) POWER delivers regulated voltage (3.3V/5V logic + 5V–12V actuator power). 2) THE BRAIN (Arduino Nano/ESP32) runs a loop thousands of times per second making decisions. 3) SENSORS (IMU, ultrasonic, encoders) measure the physical world and convert forces or distance into electrical voltage/packets. 4) ACTUATORS & DRIVERS (servos, DC/stepper motors + PCA9685/MOSFET/H-bridge) turn low-power GPIO signals into physical torque.',
      example: 'In a walking quadruped: 2S 18650 + UBEC (Power) feeds ESP32 (Brain), which reads MPU6050 tilt (Sense) and commands PCA9685 + 12 MG90S servos (Muscles).',
      tip: 'Design your Power budget FIRST before choosing sensors or writing code—90% of beginner robot glitches are power brownouts, not software bugs.',
      quiz: [
        { q: 'Which subsystem bridges weak 20mA microcontroller signals to high-current motors?', opts: ['Drivers (PCA9685, MOSFETs, H-Bridges)', 'Sensors', 'Pull-up resistors'], ans: 0 },
        { q: 'Why does a microcontroller never power 12 servos directly through its USB chip?', opts: ['USB regulators overheat/collapse at high amps', 'USB uses AC power', 'Servos require 240V'], ans: 0 }
      ]
    },
    {
      id: 'reading_schematics',
      track: 'basics',
      title: 'How to Read Circuit Schematics & Component Symbols',
      formula: 'Nodes (Dots) = Connected   |   Unmarked Crossing = Not Connected',
      summary: 'Schematics map electrical topology rather than physical shapes—learn VCC, GND, polarity markings, and net labels.',
      body: 'Unlike photos, schematics use standardized symbols and named Net Labels (e.g., `5V`, `GND`, `SDA`). Two wires sharing the exact same net name are connected even if no line is drawn between them! Watch polarity symbols closely: diodes have a stripe on the Cathode (`-`), LEDs mark Anode (`+`) with a longer leg, and electrolytic capacitors mark Negative (`-`) with a white stripe.',
      example: 'In our Wokwi simulator, every green dot (`SDA`), yellow dot, or rail label shows electrical connectivity inside the netlist regardless of bend angles.',
      tip: 'Never trust wire insulation color alone in borrowed diagrams—always trace pin label to pin label (`A4 → SDA`, `GND → GND`).',
      quiz: [
        { q: 'On an electrolytic capacitor or diode, what does the printed white stripe indicate?', opts: ['Negative / Cathode (-) terminal', 'Positive (+) terminal', 'I2C clock pin'], ans: 0 },
        { q: 'If two distant circuit blocks both connect to a downward triangle labeled `GND`, they are:', opts: ['Electrically shorted to the same 0V reference', 'Isolated from each other', 'At +5V potential'], ans: 0 }
      ]
    },
    {
      id: 'breadboard_internals',
      track: 'basics',
      title: 'How Solderless Breadboards Work Internally',
      formula: '+/- Rails = Horizontal Bus Bars   |   A-E & F-J = Vertical 5-Hole Clips',
      summary: 'Avoid accidental short circuits by memorizing which holes are connected underneath the plastic.',
      body: 'Under the white plastic grid sit spring-loaded brass clips. The outer red (+) and blue (-) power rails run horizontally along the length of the board. The center prototyping grid is divided by a center DIP trench (for chips like Arduino Nano or DIP ICs): each 5-hole vertical column (`A1..E1` on top, `F1..J1` on bottom) is electrically connected, while top and bottom halves remain isolated across the trench.',
      example: 'Placing an Arduino Nano straddling the center trench exposes all left-hand and right-hand pins across separate 5-hole columns with zero shorting.',
      tip: 'Sticking both legs of an LED or resistor into the SAME 5-hole column shorts its legs together!',
      quiz: [
        { q: 'In a standard breadboard center area, which holes are connected together?', opts: ['Vertical 5-hole columns on one side of the center gap', 'Every hole across the center trench', 'Entire rows horizontally end-to-end'], ans: 0 },
        { q: 'Why do dual-row chips (DIP ICs / Arduino Nano) sit across the center divider notch?', opts: ['So left pins and right pins do not short together', 'To save plastic', 'To cool down the chip faster'], ans: 0 }
      ]
    },
    {
      id: 'multimeter_checklist',
      track: 'basics',
      title: 'Multimeter Basics & Safe First Power-Up Checklist',
      formula: 'Unpowered Ohms/Continuity FIRST → Powered DC Volts SECOND',
      summary: 'A $15 digital multimeter catches shorted rails and wrong voltages in 10 seconds before anything smokes.',
      body: 'Follow a strict 4-step power-on discipline: 1) With power OFF, set meter to Continuity (beep) and probe `VCC` vs `GND` — hearing a steady beep means a dead short! Fix it before plugging power. 2) Power ONLY your regulator/UBEC first without expensive servos/MCUs plugged in. 3) Switch meter to DC Volts (`20V` range), black probe on `GND`, red on `VOUT` — verify exact `5.0V` or `3.3V`. 4) Turn power OFF, plug in MCU & peripherals, then power ON.',
      example: 'Before connecting MG90S servos to a new UBEC, probing `UBEC_VOUT` vs `GND` immediately spots if the jumper was left on 7.4V.',
      tip: 'NEVER measure Resistance/Continuity on a powered-on circuit—the meter’s test current will read garbage or blow its internal fuse.',
      quiz: [
        { q: 'What does a continuous beep when checking Continuity between `5V` and `GND` mean?', opts: ['Dead short circuit — do NOT apply battery power!', 'Healthy battery voltage', 'Open un-wired circuit'], ans: 0 },
        { q: 'When testing a new UBEC voltage regulator, which check comes first?', opts: ['Continuity check unpowered, then verify Vout un-loaded', 'Plug all 12 servos in immediately', 'Measure Ohms while battery is attached'], ans: 0 }
      ]
    },

    // TRACK 1: ELECTRONICS & MOTOR DRIVERS (electronics)
    {
      id: 'ohms_law',
      track: 'electronics',
      title: 'Voltage, Current, Resistance & Ohm’s Law',
      formula: 'V = I × R   |   P = V × I = I² × R',
      summary: 'Voltage (V) is electrical pressure pushing electrons; Current (I, Amps) is flow rate; Resistance (R, Ohms) opposes flow.',
      body: 'Every circuit obeys Ohm’s Law: doubling voltage doubles current, while doubling resistance halves current. Power (P, Watts) measures heat dissipated. A small 1/4W (250mW) axial resistor gets hot if P exceeds 0.25W, and a typical 5mm LED burns out above ~30mA continuous current.',
      example: '5V supply driving a red LED (Vf = 2.0V) with a 220Ω resistor: voltage across resistor is 5.0 - 2.0 = 3.0V. Current I = 3.0V / 220Ω = 13.6mA (bright & safe!). Power dissipated = 3.0V × 0.0136A = 41mW.',
      tip: 'Current is DRAWN by the load, not forced by the supply: a 5V 8A UBEC safely powers a 15mA LED (with a 220Ω resistor) just fine.',
      quiz: [
        { q: 'With a 5V source and red LED (Vf = 2V), what current flows through a 300Ω resistor?', opts: ['10 mA', '100 mA', '1.5 mA'], ans: 0 },
        { q: 'If you keep voltage constant and halve resistance R, what happens to current I?', opts: ['Current doubles', 'Current halves', 'Current stays the same'], ans: 0 }
      ]
    },
    {
      id: 'series_parallel_gnd',
      track: 'electronics',
      title: 'Series vs. Parallel & Why Common GND Matters',
      formula: 'Series: Rtot = R1 + R2   |   Parallel: Vsame, Itot = I1 + I2',
      summary: 'Voltage is always measured BETWEEN two points; separate power supplies only understand each other when sharing 0V GND.',
      body: 'In a series path, the exact same current flows through every component while voltage divides across them. In parallel branches, every device sees the full supply voltage and currents add up. When an ESP32/Arduino (USB 5V) sends a PWM signal wire to a servo powered by a UBEC battery pack, electrons on that signal pin need a return path — connecting GND to GND makes 0V mean the exact same thing on both boards.',
      example: 'If Servo V+ comes from a UBEC and signal PWM comes from an Arduino Nano without a shared GND wire, the servo twitches uncontrollably because the PWM voltage floats randomly relative to the servo ground.',
      tip: 'One missing GND wire between MCU and motor driver is the #1 cause of erratic jittering servos.',
      quiz: [
        { q: 'Why must an external servo battery share a GND wire with the microcontroller?', opts: ['To establish a shared 0V reference for signals', 'To charge the battery from USB', 'To double voltage to 10V'], ans: 0 },
        { q: 'Three 500mA servos wired in parallel across a 5V UBEC draw a combined:', opts: ['1500 mA at 5V', '500 mA at 15V', '166 mA at 5V'], ans: 0 }
      ]
    },
    {
      id: 'resistor_roles',
      track: 'electronics',
      title: 'Resistors: Current Limit, Pull-Ups & Dividers',
      formula: 'Vout = Vin × R2 / (R1 + R2)',
      summary: 'Beyond protecting LEDs, resistors anchor floating digital pins and scale analog sensor voltages.',
      body: 'An unconnected CMOS input pin acts like an antenna picking up static and mains hum (floating). A 10kΩ–50kΩ pull-up resistor gently ties the pin to VCC until a pushbutton shorts it to GND cleanly. Voltage dividers pair two resistors (or one sensor like an LDR/NTC + fixed 10kΩ resistor) so changing resistance turns into a measurable voltage for analogRead().',
      example: 'Using `pinMode(4, INPUT_PULLUP)` turns on an internal resistor inside the MCU, making the pin read HIGH (1) when idle and LOW (0) when pressed to GND.',
      tip: 'Never use a voltage divider to power motors or chips—load current changes the ratio immediately. Only feed dividers into high-impedance ADC/GPIO inputs.',
      quiz: [
        { q: 'What problem does a pull-up resistor solve on a pushbutton pin?', opts: ['Prevents floating random noise when unpressed', 'Increases LED brightness', 'Boosts 3.3V to 5V'], ans: 0 },
        { q: 'In an equal divider (R1 = R2 = 10kΩ) fed by 5.0V, Vout is:', opts: ['2.50 V', '5.00 V', '1.25 V'], ans: 0 }
      ]
    },
    {
      id: 'capacitors_decoupling',
      track: 'electronics',
      title: 'Capacitors & Servo Brownout Suppression',
      formula: 'Q = C × V   |   I = C × (dV / dt)',
      summary: 'Large electrolytic capacitors absorb instantaneous current spikes so rails do not collapse under sudden servo loads.',
      body: 'A capacitor resists sudden changes in voltage by storing electric charge between foil plates separated by an oxide dielectric. When 4–12 servos accelerate together, wire inductance slows down battery response for a few milliseconds. A 1000µF bulk capacitor placed right next to the servo V+/GND rail supplies that surge locally. Electrolytic caps are polarized: the white stripe (-) MUST connect to GND.',
      example: 'If 4 servos pull a 2.5A startup spike for 2ms, a 1000µF cap limits the instantaneous droop while the UBEC regulator catches up, saving the MCU from resetting.',
      tip: 'Add 0.1µF (100nF) ceramic capacitors right next to MCU VCC/GND pins for MHz switching noise, plus 1000µF electrolytic across motor rails for low-frequency sag.',
      quiz: [
        { q: 'What happens if an electrolytic capacitor is wired backwards (+ to GND, - to V+)?', opts: ['Dead short / dielectric breakdown & failure', 'Higher capacitance', 'Faster PWM frequency'], ans: 0 },
        { q: 'Why do robotics builds put a 1000µF capacitor on the PCA9685 V+ rail?', opts: ['Buffer sudden servo current spikes to stop brownouts', 'Step voltage up to 12V', 'Replace the I2C clock wire'], ans: 0 }
      ]
    },
    {
      id: 'diodes_flyback',
      track: 'electronics',
      title: 'Diodes, Polarity Protection & Inductive Flyback',
      formula: 'V_L = L × (dI / dt)',
      summary: 'Diodes act as one-way valves for current, crucial when switching relay or motor coils.',
      body: 'Standard silicon diodes conduct when forward-biased above ~0.7V (Schottky ~0.3V) and block reverse flow. Inductors (relays, solenoids, DC motors) resist sudden drops in current: snapping a relay coil OFF creates a huge negative voltage spike (often >100V) that can destroy transistors and MCUs unless a reverse "flyback" diode gives coil current a safe loop to decay.',
      example: 'Always place a 1N4007 or 1N5819 flyback diode in parallel with any relay/solenoid coil (cathode stripe toward +VCC).',
      tip: 'Putting a Schottky diode in series with battery V+ stops accidental reverse battery insertion from smoking your controller.',
      quiz: [
        { q: 'Why does an inductive relay coil create a voltage spike when turned OFF?', opts: ['Magnetic field collapses and opposes the change in current', 'The plastic housing heats up', 'It acts like a resistor divider'], ans: 0 },
        { q: 'Approximate forward voltage drop of a silicon 1N4007 diode is:', opts: ['~0.7 V', '~5.0 V', '0.01 V'], ans: 0 }
      ]
    },
    {
      id: 'mosfets_hbridge',
      track: 'electronics',
      title: 'MOSFET Switches & H-Bridges (Driving DC Motors)',
      formula: 'I_load = 1–10A controlled by MCU Gate V_GS >= V_GS(th)',
      summary: 'How a 20mA Arduino/ESP32 pin switches heavy DC motors one-way (MOSFET) or both directions (H-Bridge).',
      body: 'An N-Channel Logic-Level MOSFET (e.g. IRLZ44N) acts like an electronically controlled relay with zero moving parts: raising the Gate above 3.3V/5V drops Drain-to-Source resistance (`Rds(on)`) to milliohms so amps flow cleanly to GND! Add a 10kΩ Gate pull-down resistor so pins stay OFF during boot. To spin a DC motor BOTH Forward and Reverse (plus active brake), 4 MOSFETs form an "H"-shaped bridge (`TB6612FNG` / `DRV8833` — far more efficient than old L298N modules).',
      example: 'Never use an IRF520/IRF540 directly from a 3.3V ESP32—their Gate threshold needs 10V to fully open, overheating at 3.3V. Always pick "logic-level" MOSFETs (`IRLZ` / `AO3400`).',
      tip: 'Prefer `TB6612FNG` or `DRV8833` MOSFET H-bridges over old `L298N` BJT boards—L298N wastes ~2V inside the chip as heat!',
      quiz: [
        { q: 'What is the purpose of a 10kΩ resistor between a MOSFET Gate and GND?', opts: ['Keeps the motor OFF while MCU pins float during startup', 'Reduces motor RPM by 50%', 'Replaces the battery'], ans: 0 },
        { q: 'To reverse spinning direction of a DC motor under software control, you need an:', opts: ['H-Bridge (e.g., TB6612FNG / DRV8833)', 'Electrolytic capacitor', 'Pull-up resistor'], ans: 0 }
      ]
    },
    {
      id: 'batteries_ubec',
      track: 'electronics',
      title: 'Li-Ion Packs, Switching UBECs & Battery Monitoring',
      formula: 'Efficiency = Pout / Pin   |   P_LDO_heat = (Vin - Vout) × I',
      summary: 'Powering robots efficiently with 2S/3S packs, buck converters, and ADC low-voltage cutoffs.',
      body: 'A 2S 18650 pack spans 8.4V full → 7.4V nominal → 6.4V empty cutoff (discharging below 3.0V/cell permanently damages Li-Ion chemistry!). Linear LDOs burn `(8.4 - 5.0) × I` as heat, whereas switching buck UBECs chop power efficiently at ~90% efficiency. Note: MG90S servos are rated max 6.0V — 7.4V burns them! To protect your pack, wire a divider (e.g. 10kΩ + 4.7kΩ) into an ADC pin to read pack voltage and halt motion below 6.6V.',
      example: 'On 2S battery (8.4V max) into an ESP32 (3.3V ADC max): R1 = 22kΩ, R2 = 10kΩ divides 8.4V down to 8.4 × (10 / 32) = 2.625V (safe for ADC!).',
      tip: 'Use protected high-drain 18650 cells (10A+ continuous rating) or a proper 2S BMS so servo stalls don’t trip or overheat cells.',
      quiz: [
        { q: 'Dropping 8.4V to 5.0V at 1.0A with a linear LDO wastes how much power as heat?', opts: ['3.4 W', '0.5 W', '12.0 W'], ans: 0 },
        { q: 'Why measure battery pack voltage via a resistor divider on an ADC pin?', opts: ['Stop walking before Li-Ion drops below safe 3.2V/cell', 'Double PWM frequency', 'Drive stepper coils directly'], ans: 0 }
      ]
    },

    // TRACK 2: SIGNALS, LOGIC & PROTOCOLS (signals)
    {
      id: 'logic_adc',
      track: 'signals',
      title: '3.3V vs. 5V Logic Levels & ADC Resolution',
      formula: 'Step Size = Vref / (2^N - 1)',
      summary: 'Microcontrollers speak binary voltages and quantize analog voltages into integer steps.',
      body: 'ESP32 and RP2040 chips operate on 3.3V CMOS logic; feeding 5V into their GPIO pins can fry protection diodes unless a level shifter is used. Classic Arduinos (Nano/Uno/Mega) run 5V logic. An Analog-to-Digital Converter (ADC) maps 0..Vref onto integers: 10-bit AVR gives 0..1023 (~4.88 mV/step), whereas 12-bit ESP32 gives 0..4095 (~0.81 mV/step).',
      example: 'A potentiometer centered at 50% reads ~512 on an Arduino Nano and ~2048 on an ESP32 DevKit.',
      tip: '3.3V outputs usually register validly as HIGH on a 5V Arduino (> 3.0V threshold), but 5V outputs into 3.3V ESP32 inputs MUST be stepped down!',
      quiz: [
        { q: 'What is the maximum integer returned by a 10-bit `analogRead()` on Arduino Nano/Uno?', opts: ['1023', '4095', '255'], ans: 0 },
        { q: 'Which microcontroller family uses 3.3V GPIO logic natively?', opts: ['ESP32 & Nano RP2040', 'Arduino Uno R3', 'Arduino Mega 2560'], ans: 0 }
      ]
    },
    {
      id: 'pwm_servo',
      track: 'signals',
      title: 'PWM Duty Cycle & 50 Hz Servo Encoding',
      formula: 'Duty = T_on / T_period   |   50 Hz → T_period = 20,000 µs',
      summary: 'How digital ON/OFF switching dims LEDs linearly and commands exact servo angles.',
      body: 'Microcontroller pins cannot natively output 2.5V DC; instead they toggle between 0V and VCC hundreds or thousands of times per second. For LEDs (`analogWrite(pin, 128)` = 50% duty), your eye averages rapid pulses into half brightness. Hobby servos ignore average voltage and measure exact pulse duration inside each 20ms frame: ~1000µs = 0°, 1500µs = 90° center, ~2000µs = 180°. On PCA9685 (12-bit = 4096 ticks), ticks = (us / 20000) × 4096 (roughly 150..520).',
      example: '`pwm.setPWM(0, 0, 335)` sends ~1.63ms pulses 50 times/sec to center channel 0.',
      tip: 'Real servos can buzz if commanded past mechanical hard stops (0° or 180°)—calibrate safe min/max ticks per joint!',
      quiz: [
        { q: 'One 50 Hz hobby servo frame lasts:', opts: ['20 ms (20,000 µs)', '1 ms', '100 ms'], ans: 0 },
        { q: '`analogWrite(9, 64)` produces roughly what duty cycle?', opts: ['25%', '50%', '75%'], ans: 0 }
      ]
    },
    {
      id: 'i2c_protocol',
      track: 'signals',
      title: 'I2C Bus: Two Wires, Multiple Chips',
      formula: 'SDA (Data) + SCL (Clock) · 7-bit Addresses (0x08..0x77)',
      summary: 'Share PCA9685 servo drivers, MPU6050 IMUs, OLEDs, and LCDs all on the same SDA + SCL pair.',
      body: 'I2C uses open-drain drivers with pull-up resistors (typically 4.7kΩ to VCC) so devices only pull lines LOW and never short HIGH against LOW. Every transaction begins with a START condition, followed by a 7-bit chip address (e.g. PCA9685 = 0x40, LCD = 0x27, MPU6050 = 0x68), a Read/Write bit, and an ACK bit pulled low by the matching slave chip.',
      example: 'Two PCA9685 boards share A4 (SDA) and A5 (SCL) simultaneously if one has solder bridge A0 closed so its address becomes 0x41.',
      tip: 'Run an "I2C Scanner" sketch whenever a screen or IMU stays blank—it immediately prints every responding hex address!',
      quiz: [
        { q: 'On Arduino Nano/Uno, which pins are hardware I2C SDA and SCL?', opts: ['A4 (SDA) and A5 (SCL)', 'D0 and D1', 'D9 and D10'], ans: 0 },
        { q: 'Why can PCA9685 (0x40) and MPU6050 (0x68) share the exact same 2 wires?', opts: ['Each chip listens only to packets matching its unique I2C address', 'I2C alternates frequencies per sensor', 'SCL carries power while SDA carries data'], ans: 0 }
      ]
    },
    {
      id: 'spi_uart_stepper',
      track: 'signals',
      title: 'SPI, UART Serial & Stepper STEP/DIR Drivers',
      formula: 'SPI: Full-Duplex MHz   |   UART: TX↔RX   |   Stepper: 200 × Microstep',
      summary: 'High-speed buses (SPI/UART) plus how modern CNC/robotic stepper drivers use just 2 control pins.',
      body: 'UART requires TX→RX crossed with matching baud rate (115200 bps). SPI uses 4 wires (SCK, MOSI, MISO, plus CS per device) for 10–40 MHz SD cards & displays. For NEMA-17 stepper motors, real builds use dedicated drivers like `A4988` or silent `TMC2209`: the MCU simply toggles `STEP` once per microstep (e.g. 1/16 microstep = 3,200 pulses/rev) and sets `DIR` HIGH/LOW for direction while the driver chops coil current cleanly.',
      example: 'Using `TMC2209` with 1/8 microstepping turns jerky 1.8° steps into buttery-smooth 0.225° steps with current limiting.',
      tip: 'Never unplug a stepper motor coil while its driver chip is powered—the inductive arc will kill an A4988 instantly!',
      quiz: [
        { q: 'How should UART pins be connected between two devices?', opts: ['TX to RX and RX to TX (crossed)', 'TX to TX and RX to RX', 'Both tied to SDA'], ans: 0 },
        { q: 'What advantage does 1/16 microstepping on a TMC2209/A4988 driver provide?', opts: ['Much smoother, quieter angular resolution between full steps', 'Eliminates need for power supply', 'Converts stepper into an I2C sensor'], ans: 0 }
      ]
    },

    // TRACK 3: EMBEDDED C++ & SOFTWARE ARCHITECTURE (firmware)
    {
      id: 'setup_loop_millis',
      track: 'firmware',
      title: 'Firmware Lifecycle: setup(), loop() & millis()',
      formula: 'if (millis() - lastMs >= intervalMs) { lastMs = millis(); ... }',
      summary: 'Why `delay()` freezes robots and how non-blocking `millis()` multitasking solves it.',
      body: 'When an MCU boots, `setup()` executes once to initialize pinMode(), Serial, and I2C buses, then `loop()` repeats forever as fast as possible. Using `delay(1000)` halts button checks, IMU stabilization, and safety stops for a full second! Comparing `millis() - lastMs >= interval` updates tasks right on schedule while keeping the loop responsive thousands of times per second.',
      example: 'Blink an LED every 500ms while simultaneously sampling an ultrasonic sensor every 50ms using two independent `lastMs` timers.',
      tip: 'Always write `millis() - lastMs >= interval` (subtraction!), NOT `millis() >= lastMs + interval`—subtraction handles 49-day integer rollover without glitches.',
      quiz: [
        { q: 'Why is heavy use of `delay()` bad in responsive robotics firmware?', opts: ['Blocks sensor reads and button inputs while waiting', 'Corrupts Flash memory', 'Changes I2C clock polarity'], ans: 0 },
        { q: 'How many times does `setup()` run after power-up?', opts: ['Once (unless reset/brownout occurs)', 'On every loop iteration', 'Only when Serial is open'], ans: 0 }
      ]
    },
    {
      id: 'types_memory',
      track: 'firmware',
      title: 'Embedded C++ Types, Overflow & Memory',
      formula: 'uint8_t: 0..255   |   int16_t: -32768..32767   |   Nano SRAM: 2 KB',
      summary: 'Choose fixed-width integers carefully and guard scarce microcontroller SRAM.',
      body: 'Desktop PCs have gigabytes of RAM, whereas an Arduino Uno/Nano has only 2,048 bytes (2 KB) of SRAM! Using oversized `String` concatenations in tight loops fragments memory, and storing `millis()` in a signed 16-bit `int` overflows after just 32.7 seconds (`unsigned long` lasts ~49.7 days). Prefer fixed-width types (`uint8_t`, `int16_t`, `uint32_t`).',
      example: '`uint8_t pwmVal = 255; pwmVal += 1;` wraps around silently to `0` (integer overflow!).',
      tip: 'Use `F("Long log string")` on AVR Arduinos to keep static serial messages in Flash instead of wasting precious 2 KB SRAM.',
      quiz: [
        { q: 'What is the maximum value of an unsigned 8-bit `uint8_t`?', opts: ['255', '127', '1023'], ans: 0 },
        { q: 'Which variable type should always store `millis()` timestamps?', opts: ['unsigned long (uint32_t)', 'int8_t', 'bool'], ans: 0 }
      ]
    },
    {
      id: 'debounce_interrupts',
      track: 'firmware',
      title: 'Switch Bounce Filtering & Hardware Interrupts',
      formula: 'Mechanical bounce ≈ 5–20 ms settling window',
      summary: 'Clean noisy mechanical contacts in software and catch microsecond pulses using interrupts.',
      body: 'Inside a tactile button, springy metal leaves physically bounce on/off 5–20 times over ~10ms during a single finger press, triggering multiple false counts unless debounced via a timestamp filter. Meanwhile, rotary encoders spin faster than a slow `loop()`, so hardware interrupts (`attachInterrupt`) pause main code for microseconds on a rising/falling edge to never miss a step.',
      example: 'Only accept a button transition if `millis() - lastEdgeMs > 30`.',
      tip: 'Variables shared between an Interrupt Service Routine (ISR) and `loop()` must be marked `volatile` so the compiler doesn’t cache stale copies.',
      quiz: [
        { q: 'Without debouncing, one tactile press often reads as:', opts: ['Several rapid HIGH/LOW triggers', 'Analog voltage 2.5V', 'An I2C NACK'], ans: 0 },
        { q: 'Why keep Interrupt Service Routines (ISRs) tiny and fast with no `delay()`?', opts: ['Other interrupts & millis() pause inside an ISR', 'ISRs run only on the PC', 'ISRs use 12V rails'], ans: 0 }
      ]
    },
    {
      id: 'state_machines',
      track: 'firmware',
      title: 'Finite State Machines (FSM) for Autonomous Robots',
      formula: 'enum RobotState { IDLE, CALIBRATE, WALK, AVOID, ESTOP };',
      summary: 'Replace spaghetti `if/else` flags with crystal-clear robot modes and safe transitions.',
      body: 'Once a robot handles walking, obstacle avoidance, low-battery shutdown, and manual overrides simultaneously, nested boolean flags become impossible to debug. A Finite State Machine defines mutually exclusive modes via an `enum` and a single `switch (robotState)` inside `loop()`. Each state knows exactly what actuators to drive and what sensor condition triggers the next state transition.',
      example: 'In `WALK`: if `distCm < 20`, transition `stateStartMs = millis(); robotState = AVOID;` cleanly starting a 600ms turn.',
      tip: 'Always include an explicit `ESTOP` / `SAFE_PARK` state that centers or disables motors on fault or low battery.',
      quiz: [
        { q: 'Why are Finite State Machines preferred over tangled boolean flags?', opts: ['Robot can only be in one clear mode at a time with explicit transitions', 'Uses zero Flash memory', 'Eliminates all wiring requirements'], ans: 0 },
        { q: 'If battery falls below safe cutoff while walking, what transition should trigger?', opts: ['Enter SAFE_PARK / ESTOP immediately', 'Increase servo PWM frequency', 'Disable GND'], ans: 0 }
      ]
    },
    {
      id: 'wireless_watchdog',
      track: 'firmware',
      title: 'Wireless Control (Wi-Fi / ESP-NOW / BLE) & Watchdogs',
      formula: 'if (millis() - lastPacketMs > 500) { enterSafeStop(); }',
      summary: 'Choosing low-latency links and preventing runaway robots when signal drops.',
      body: 'Wi-Fi WebSockets are great for browser dashboards (~15–50ms latency), BLE suits phone apps, and `ESP-NOW` lets two ESP32s talk peer-to-peer in <3ms without a router. Never assume wireless packets keep arriving! Every remote-controlled robot needs a Watchdog timeout: record `lastPacketMs = millis()` whenever a valid command arrives, and automatically halt wheels/gaits if silence exceeds ~500ms.',
      example: 'Without a 500ms packet watchdog, walking out of Wi-Fi range leaves your quadruped marching straight off a table at its last velocity command!',
      tip: 'Send compact fixed structs or concise CSV telemetry (`#120,45`) at 20–50 Hz instead of huge JSON blobs for snappy wireless control.',
      quiz: [
        { q: 'What is the job of a communications Watchdog timer on an RC/Wi-Fi robot?', opts: ['Stop motion safely if control packets stop arriving', 'Charge the battery faster', 'Encrypt resistor values'], ans: 0 },
        { q: 'Which ESP32 wireless protocol offers ultra-low latency (<3ms) remote-to-robot control without a Wi-Fi router?', opts: ['ESP-NOW', 'HTTP REST polling', 'FTP'], ans: 0 }
      ]
    },

    // TRACK 4: MECHANICS, WIRING & 3D PRINTING (mechanics)
    {
      id: 'torque_leverage',
      track: 'mechanics',
      title: 'Torque & Leverage Math (Sizing Servos Before Buying)',
      formula: 'τ = F × d   |   Safety Factor ≥ 2.0× Static Load',
      summary: 'Calculate whether your servos can physically lift your robot at a given leg length before 3D printing.',
      body: 'Servo datasheets specify stall torque in `kg·cm` (e.g., MG90S = `2.2 kg·cm` at 6V): meaning it stalls holding `2.2 kg` on a `1 cm` horn—or `0.22 kg` on a `10 cm` leg! Always compute required torque from Robot Weight divided across supporting legs (`N`), multiplied by horizontal moment arm (`L cm`), and keep a 2× safety margin so servos accelerate dynamically without overheating.',
      example: 'A `1.2 kg` quadruped standing on 2 diagonal legs during a trot puts `0.6 kg` per leg. With `8 cm` femur reach, required torque is `0.6 × 8 = 4.8 kg·cm` — an MG90S (`2.2`) will stall; step up to MG996R (`10 kg·cm`) or DS3218 (`20 kg·cm`)!',
      tip: 'Stall torque is measured at ZERO speed right before stalling; never run servos continuously above ~50% of rated stall torque.',
      quiz: [
        { q: 'At a 10 cm leg extension, how much mass can a 10 kg·cm servo barely hold at stall?', opts: ['1.0 kg', '10.0 kg', '100 kg'], ans: 0 },
        { q: 'If leg length DOUBLES for the same robot weight, required joint torque:', opts: ['Doubles (×2)', 'Halves (÷2)', 'Stays unchanged'], ans: 0 }
      ]
    },
    {
      id: 'gears_bearings',
      track: 'mechanics',
      title: 'Gear Ratios, Bearings & Mechanical Efficiency',
      formula: 'Gear Ratio = Z_driven / Z_driver   |   τ_out = τ_in × Ratio × η',
      summary: 'Multiply motor torque with gearboxes, eliminate friction with ball bearings, and support shafts cleanly.',
      body: 'Small high-RPM motors lack torque until geared down (`Ratio = Driven teeth / Driver teeth`). Higher ratio multiplies torque and reduces speed proportionally. Meanwhile, plastic-on-plastic friction eats 30–50% of servo power under side loads! Placing radial ball bearings (like `608ZZ` or `MR105`) on the opposite side of every high-load servo joint prevents shaft bending and cuts current draw dramatically.',
      example: 'Adding a cheap flange bearing opposite an MG996R thigh servo horn stops gear-tooth stripping during impacts.',
      tip: 'Avoid cantilever loads (hanging a whole leg solely on one plastic servo spline); support both sides with a clevis/bearing bracket!',
      quiz: [
        { q: 'Driving a 40-tooth gear from a 10-tooth pinion produces what speed/torque effect?', opts: ['4× torque at 1/4th speed', '1/4th torque at 4× speed', 'Same speed and torque'], ans: 0 },
        { q: 'Why mount a ball bearing opposite high-torque servo joints?', opts: ['Supports radial bending load and eliminates plastic friction', 'Increases voltage', 'Reduces I2C address collisions'], ans: 0 }
      ]
    },
    {
      id: 'printing_3d_robots',
      track: 'mechanics',
      title: '3D Printing for Robotics: Tolerances & Layer Orientation',
      formula: 'Clearance: +0.20..0.30 mm   |   Layers ∥ Tension = Weak!',
      summary: 'Design 3D-printed brackets that actually bolt together tightly and won’t snap along layer lines.',
      body: 'FDM prints are anisotropic: parts are strongest ALONG extruded filament paths and weakest pulling layers APART (Z-axis delamination). Orient brackets, leg links, and motor mounts flat so bending stresses travel through continuous perimeters, not across layer seams! Add `0.2–0.3 mm` clearance on sliding fits (`M3` hole = `3.2–3.3 mm`, `M3` nut hex trap = `5.7 mm`). Use `PETG` or `PLA+` with 4+ perimeters (shells count more for strength than 100% infill).',
      example: 'Printing a robot leg standing vertically looks clean, but snaps right across the knee hole under load; print it lying flat on its side!',
      tip: 'Heat-set brass M3 threaded inserts (`Voron/Ruthex style`) into PETG make repeatable screw joints that never strip like tapping raw plastic.',
      quiz: [
        { q: 'Which direction is weakest in a 3D-printed FDM mechanical part?', opts: ['Pulling perpendicular to layer lines (Z-axis delamination)', 'Along continuous perimeter walls', 'Diagonal at 45°'], ans: 0 },
        { q: 'What hole diameter typically gives a clean sliding fit for an M3 screw on hobby printers?', opts: ['3.2 – 3.3 mm', '2.5 mm', '6.0 mm'], ans: 0 }
      ]
    },
    {
      id: 'wiring_debug_flow',
      track: 'mechanics',
      title: 'Wire Gauge (AWG), Soldering & 5-Step Robot Debugging',
      formula: 'Dupont Jumper ≈ 1–2A max   |   18–16 AWG Silicone = 10–15A Main Bus',
      summary: 'Prevent melted jumper wires and troubleshoot non-working robots in minutes instead of hours.',
      body: 'Tiny 28 AWG Dupont breadboard wires are great for GPIO/I2C signals, but trying to push 5A–8A battery/UBEC power through one Dupont wire causes huge voltage drop and hot insulation! Route main battery/UBEC power with thick `16–18 AWG` flexible silicone wire. When a robot stops responding, follow the 5-step debug funnel: 1) Measure Battery & Logic Rails (`5V`/`3.3V`), 2) Check Shared `GND`, 3) Run Serial/I2C Scanner (`0x40`/`0x68`), 4) Test 1 Actuator alone with minimal sketch, 5) Re-attach full gait code.',
      example: 'Good solder joints look like shiny concave volcanoes wetting both pad and wire—dull round blobs are "cold joints" that crack under vibration.',
      tip: 'Wrap exposed solder splices in heat-shrink tubing BEFORE soldering so a loose wire never shorts against a carbon/aluminum frame.',
      quiz: [
        { q: 'Why avoid using thin Dupont jumper wires for main 2S battery/UBEC power rails?', opts: ['High resistance causes severe voltage drop & overheating', 'Dupont wires block I2C clocks', 'Silicone wires have lower capacitance'], ans: 0 },
        { q: 'What is step 1 when a newly powered robot refuses to move?', opts: ['Verify supply & logic rail voltages + common GND with a multimeter', 'Rewrite inverse kinematics from scratch', 'Order a bigger battery'], ans: 0 }
      ]
    },

    // TRACK 5: SENSORS, CONTROL & QUADRUPEDS (robotics)
    {
      id: 'sensor_filtering',
      track: 'robotics',
      title: 'Sensor Noise, Low-Pass & Complementary Filtering',
      formula: 'LPF: y = α·x + (1-α)·y_prev   |   Comp: θ = 0.98·(θ+ω·dt) + 0.02·θ_acc',
      summary: 'Turn twitchy real-world ultrasonic/IMU readings into smooth, drift-free signals.',
      body: 'Real sensors always contain high-frequency jitter (motor vibrations shaking the MPU6050 accelerometer) or sporadic outliers. An Exponential Moving Average (Low-Pass Filter, `α = 0.1..0.3`) smooths noise in just 1 line of code without arrays. For IMU attitude estimation: accelerometers wobble when shaking but don’t drift long-term; gyroscopes are silky smooth short-term (`ω · dt`) but drift slowly over time. Combining 98% integrated gyro + 2% accelerometer angle gets the best of both worlds!',
      example: 'Smooth ultrasonic distance: `smoothDist = 0.25 * rawDist + 0.75 * smoothDist;` rejects sudden single-ping spikes.',
      tip: 'Smaller `α` (e.g. `0.05`) gives super smooth output at the cost of higher lag; tune `α` using the Serial Plotter!',
      quiz: [
        { q: 'In `y = α * newVal + (1 - α) * y`, what happens if you decrease `α` from 0.5 to 0.05?', opts: ['Output becomes smoother but responds slower (more lag)', 'Output becomes noisier and faster', 'Filter turns off'], ans: 0 },
        { q: 'Why does a Complementary Filter blend 98% gyroscope + 2% accelerometer?', opts: ['Gyro resists vibration noise while accelerometer corrects long-term drift', 'Gyroscope measures distance in cm', 'To run servos at 7.4V'], ans: 0 }
      ]
    },
    {
      id: 'pid_control',
      track: 'robotics',
      title: 'Closed-Loop Feedback & PID Control',
      formula: 'u(t) = Kp·e + Ki·∫e dt + Kd·(de/dt)',
      summary: 'How robots hold balance smoothly using IMU error + Proportional, Integral, Derivative terms.',
      body: 'Open-loop control commands an actuator blindly without measuring whether it succeeded. Closed-loop PID measures error `e = target - actual` (for example roll/pitch tilt from an MPU6050): P pushes toward target proportional to error, I removes tiny steady-state sag over time, and D acts like a shock absorber damping overshoot & oscillation.',
      example: 'Too much `Kp` with zero `Kd` makes a balancing robot oscillate violently back and forth; adding `Kd` damps the overshoot.',
      tip: 'Always tune PID in order: set Ki=0, Kd=0, raise Kp until gentle oscillation, increase Kd to damp it out, then add small Ki only if steady error remains.',
      quiz: [
        { q: 'Which PID term acts like damping/friction to reduce overshoot and oscillation?', opts: ['Derivative (Kd)', 'Proportional (Kp)', 'Integral (Ki)'], ans: 0 },
        { q: 'If target tilt is 0° and measured MPU6050 roll is +6°, what is error e?', opts: ['-6° (pushes back toward 0°)', '+36°', '0°'], ans: 0 }
      ]
    },
    {
      id: 'inverse_kinematics',
      track: 'robotics',
      title: '2-DOF / 3-DOF Leg Inverse Kinematics',
      formula: 'cos(knee) = (L1² + L2² - r²) / (2·L1·L2),   r = √(x² + y²)',
      summary: 'Convert desired foot position (X, Y, Z) in millimeters into exact servo joint angles via trigonometry.',
      body: 'Forward kinematics asks: "given joint angles, where is the foot?" Robotics needs the reverse — Inverse Kinematics (IK): given target foot `(x, y)` in workspace coordinates, reach `r = hypot(x, y)` forms a triangle with thigh `L1` and shin `L2`. Law of Cosines solves the interior knee angle and hip offset in closed form at >100 Hz.',
      example: 'If `r > L1 + L2`, the target lies outside the leg reach (`clamp r` before `acos()` so NaN never crashes your gait loop!).',
      tip: 'Use `atan2(y, x)` instead of `atan(y / x)` so every quadrant works cleanly without division-by-zero when `x = 0`!',
      quiz: [
        { q: 'Why must you clamp cos(angle) inside [-1, +1] before calling `acos()`?', opts: ['Floating rounding beyond ±1 returns NaN', 'To speed up UART', 'Because servos rotate 360°'], ans: 0 },
        { q: 'If `L1 = 55mm` and `L2 = 55mm`, the maximum leg reach r is:', opts: ['110 mm', '55 mm', '3025 mm'], ans: 0 }
      ]
    },
    {
      id: 'gaits_balance',
      track: 'robotics',
      title: 'Center of Mass, Support Polygons & Gaits',
      formula: 'Creep: 3 feet down (triangle)   |   Trot: 2 diagonal pairs alternating',
      summary: 'Why a quadruped stays upright statically in a creep gait and dynamically in a trot.',
      body: 'To stand statically stable, the robot’s Center of Mass (CoM) vertical projection must stay inside the convex polygon formed by feet touching the ground. Lifting one leg leaves 3 feet forming a triangle (creep gait). Lifting 2 diagonal legs simultaneously (trot gait: FL+RR then FR+RL) has zero area polygon, relying on fast cadence and body roll/pitch momentum to stay balanced.',
      example: 'Before lifting Front-Left leg in a slow creep gait, shift the body CoM slightly right/rear so CoM stays inside the FR–RL–RR triangle.',
      tip: 'Start testing new mechanical legs using a static Tripod/Creep gait at low height before attempting fast dynamic Trotting!',
      quiz: [
        { q: 'Which quadruped gait keeps at least 3 feet grounded for static triangle stability?', opts: ['Creep / Wave gait', 'Trot gait', 'Gallop'], ans: 0 },
        { q: 'In a trot gait, which legs swing forward together?', opts: ['Diagonal pairs (FL+RR, then FR+RL)', 'Both front legs together', 'All 4 legs simultaneously'], ans: 0 }
      ]
    }
  ];

  const CHALLENGES = [
    {
      id: 'safe_led',
      level: 'Level 1 · Electronics',
      title: 'Protect the Bare LED',
      desc: 'This LED is wired directly between ESP32 D2 and GND without a resistor! Add a 220Ω series resistor between D2 and LED Anode (A), then Run Simulation.',
      hint1: 'Use 🔧 Auto-Fix Parts to add a 220Ω resistor, or add one manually from Power & Passives.',
      hint2: 'Wire ESP32:D2 → resistor:1, resistor:2 → LED:A, LED:C → ESP32:GND.1 (or click ⚡ Auto-Wire).',
      ubecVolt: 5.0,
      components: [
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 60, y: 120, scale: 1.24 },
        { id: 'led1', type: 'led', label: 'Status LED', x: 380, y: 160, scale: 1.2, props: { color: 'red' } }
      ],
      wires: [
        ['esp32:D2', 'led1:A'],
        ['led1:C', 'esp32:GND.1']
      ],
      code: `void setup() {\n  Serial.begin(115200);\n  pinMode(2, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(2, HIGH);\n  delay(400);\n  digitalWrite(2, LOW);\n  delay(400);\n}`
    },
    {
      id: 'fix_overvolt',
      level: 'Level 2 · Power Safety',
      title: 'Stop the 7.4V UBEC Magic Smoke',
      desc: 'Someone left the 2S UBEC voltage jumper at 7.4V! MG90S servos burn out above 6.0V. Drop UBEC voltage to safe 5.0V or 6.0V and verify it runs without smoke.',
      hint1: 'Click 5.0V (or 6.0V) in the UBEC voltage selector bar at the top of the Wokwi Bench.',
      hint2: 'Click ▶ Run Simulation to confirm no Over-Voltage fault occurs.',
      ubecVolt: 7.4,
      components: [
        { id: 'power', type: 'power', label: '2S 18650 + UBEC', x: 24, y: 24, scale: 1 },
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 34, y: 185, scale: 1.24 },
        { id: 'servo1', type: 'servo', label: 'Servo 1', x: 420, y: 90, scale: 1.1 }
      ],
      wires: [
        ['power:M360_5V', 'esp32:VIN'],
        ['power:GND', 'esp32:GND.2'],
        ['esp32:D13', 'servo1:PWM'],
        ['power:UBEC_VOUT', 'servo1:V+'],
        ['power:GND', 'servo1:GND']
      ],
      code: `#include <Servo.h>\nServo s;\nvoid setup() { s.attach(13); }\nvoid loop() {\n  s.write(45); delay(400);\n  s.write(135); delay(400);\n}`
    },
    {
      id: 'fix_cap_polarity',
      level: 'Level 2 · Power Safety',
      title: 'Fix Reversed 1000µF Capacitor',
      desc: 'Running this circuit triggers an instant Polarity Short because the 1000µF capacitor is wired backwards! Wire POS (+) to UBEC_VOUT and NEG (-) to GND.',
      hint1: 'Click the crossed red/black wires attached to the capacitor to delete them.',
      hint2: 'Click ⚡ Auto-Wire or wire power:UBEC_VOUT → cap:POS and power:GND → cap:NEG.',
      ubecVolt: 5.0,
      components: [
        { id: 'power', type: 'power', label: '2S 18650 + UBEC', x: 24, y: 24, scale: 1 },
        { id: 'cap', type: 'cap', label: '1000µF Cap', x: 320, y: 40, scale: 1 },
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 34, y: 185, scale: 1.24 }
      ],
      wires: [
        ['power:M360_5V', 'esp32:VIN'],
        ['power:GND', 'esp32:GND.2'],
        ['power:UBEC_VOUT', 'cap:NEG'],
        ['power:GND', 'cap:POS']
      ],
      code: `void setup() {\n  Serial.begin(115200);\n  pinMode(2, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(2, HIGH); delay(300);\n  digitalWrite(2, LOW); delay(300);\n}`
    },
    {
      id: 'fix_i2c_swap',
      level: 'Level 3 · Protocols',
      title: 'Un-Swap the I2C Bus',
      desc: 'PCA9685 refuses to talk because SDA (D21) and SCL (D22) are swapped! Fix the yellow/green I2C wires so SDA connects to SDA and SCL connects to SCL.',
      hint1: 'Delete the two crossed I2C wires or click ⚡ Auto-Wire.',
      hint2: 'Connect esp32:D21 → pca9685:SDA and esp32:D22 → pca9685:SCL.',
      ubecVolt: 5.0,
      components: [
        { id: 'power', type: 'power', label: '2S 18650 + UBEC', x: 24, y: 24, scale: 1 },
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 34, y: 180, scale: 1.24 },
        { id: 'pca9685', type: 'pca9685', label: 'PCA9685 #1', x: 390, y: 30, scale: 1 },
        { id: 'servo1', type: 'servo', label: 'Hip Servo', x: 690, y: 40, scale: 1.1 }
      ],
      wires: [
        ['power:M360_5V', 'esp32:VIN'],
        ['power:GND', 'esp32:GND.2'],
        ['esp32:3V3', 'pca9685:VCC'],
        ['esp32:GND.1', 'pca9685:GND'],
        ['esp32:D21', 'pca9685:SCL'],
        ['esp32:D22', 'pca9685:SDA'],
        ['power:UBEC_VOUT', 'pca9685:V+'],
        ['power:GND', 'pca9685:GND_PWR'],
        ['pca9685:CH0_PWM', 'servo1:PWM'],
        ['pca9685:CH0_V+', 'servo1:V+'],
        ['pca9685:CH0_GND', 'servo1:GND']
      ],
      code: `#include <Wire.h>\n#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);\nvoid setup() {\n  Serial.begin(115200);\n  pwm.begin();\n  pwm.setPWMFreq(50);\n}\nvoid loop() {\n  pwm.setPWM(0, 0, 220); delay(350);\n  pwm.setPWM(0, 0, 420); delay(350);\n}`
    },
    {
      id: 'scale_6_servos',
      level: 'Level 3 · Architecture',
      title: 'Scale Up an Arduino Nano + 6 Servos',
      desc: 'This Arduino Nano has 6 servos sitting on the bench with zero power or PWM drivers! Add the missing UBEC, Capacitor, and 2× PCA9685 drivers, then route all wires cleanly.',
      hint1: 'Click 🔧 Auto-Fix Parts — notice it keeps your Arduino Nano instead of replacing it!',
      hint2: 'Click ⚡ Auto-Wire to route all 6 servos cleanly onto PCA9685 channels & Nano A4/A5.',
      ubecVolt: 5.0,
      components: [
        { id: 'nano', type: 'arduino_nano', label: 'Arduino Nano', x: 30, y: 150, scale: 1.22 },
        { id: 's1', type: 'servo', label: 'Servo 1', x: 420, y: 20, scale: 1.1 },
        { id: 's2', type: 'servo', label: 'Servo 2', x: 420, y: 150, scale: 1.1 },
        { id: 's3', type: 'servo', label: 'Servo 3', x: 420, y: 280, scale: 1.1 },
        { id: 's4', type: 'servo', label: 'Servo 4', x: 640, y: 20, scale: 1.1 },
        { id: 's5', type: 'servo', label: 'Servo 5', x: 640, y: 150, scale: 1.1 },
        { id: 's6', type: 'servo', label: 'Servo 6', x: 640, y: 280, scale: 1.1 }
      ],
      wires: [],
      code: `#include <Wire.h>\n#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver pwm1(0x40);\nAdafruit_PWMServoDriver pwm2(0x41);\nvoid setup() {\n  pwm1.begin(); pwm1.setPWMFreq(50);\n  pwm2.begin(); pwm2.setPWMFreq(50);\n}\nvoid loop() {\n  for (int c = 0; c < 4; c++) pwm1.setPWM(c, 0, 260);\n  pwm2.setPWM(0, 0, 260); pwm2.setPWM(1, 0, 260);\n  delay(400);\n  for (int c = 0; c < 4; c++) pwm1.setPWM(c, 0, 410);\n  pwm2.setPWM(0, 0, 410); pwm2.setPWM(1, 0, 410);\n  delay(400);\n}`
    },
    {
      id: 'build_2wd_car',
      level: 'Build From Scratch · Motors',
      title: 'Wire a 2-Motor Obstacle Car',
      desc: 'Start with an Arduino Nano, L298N H-Bridge, 2× DC Geared Motors, and HC-SR04 Ultrasonic sensor. Add the missing 3S LiPo + LM2596 5V Buck (or use Auto-Fix) and wire all motor, logic, and sensor pins cleanly.',
      hint1: 'Click Auto-Fix Parts to add a 3S LiPo 11.1V pack and LM2596 5V Buck converter.',
      hint2: 'Wire Nano 5V/GND, L298N ENA/IN1..IN4, Motor1/Motor2 outputs, and HC-SR04 TRIG/ECHO (or click Auto-Wire).',
      ubecVolt: 5.0,
      components: [
        { id: 'nano', type: 'arduino_nano', label: 'Arduino Nano', x: 30, y: 180, scale: 1.2 },
        { id: 'l298', type: 'l298n', label: 'L298N Driver #1', x: 330, y: 60, scale: 1 },
        { id: 'm1', type: 'dc_motor', label: 'Left Motor', x: 650, y: 40, scale: 1 },
        { id: 'm2', type: 'dc_motor', label: 'Right Motor', x: 650, y: 210, scale: 1 },
        { id: 'us1', type: 'ultrasonic', label: 'HC-SR04 Sonar', x: 330, y: 270, scale: 1.05 }
      ],
      wires: [],
      code: `void setup() {\n  Serial.begin(115200);\n  pinMode(5, OUTPUT); pinMode(6, OUTPUT);\n}\nvoid loop() {\n  analogWrite(5, 190); analogWrite(6, 190);\n  Serial.println("2WD Obstacle Car running");\n  delay(400);\n}`
    },
    {
      id: 'build_oled_imu',
      level: 'Build From Scratch · I2C Bus',
      title: 'OLED + MPU6050 I2C Tilt Meter',
      desc: 'Share one ESP32 I2C bus between both an MPU6050 IMU (0x68) and an SSD1306 OLED (0x3C). Wire 3.3V power, shared GND, and SDA/SCL to GPIO21/GPIO22.',
      hint1: 'Remember: SSD1306 uses VIN, GND, DATA (SDA), CLK (SCL) pins!',
      hint2: 'Wire both MPU6050 (SDA/SCL) and SSD1306 (DATA/CLK) in parallel to ESP32 D21 and D22.',
      ubecVolt: 5.0,
      components: [
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 40, y: 140, scale: 1.24 },
        { id: 'imu', type: 'mpu6050', label: 'MPU6050 IMU', x: 380, y: 60, scale: 1.2 },
        { id: 'oled', type: 'ssd1306', label: 'OLED SSD1306', x: 380, y: 250, scale: 1.1 }
      ],
      wires: [],
      code: `#include <Wire.h>\nvoid setup() {\n  Wire.begin();\n  Serial.begin(115200);\n}\nvoid loop() {\n  Serial.println("I2C Tilt Meter Active");\n  delay(350);\n}`
    },
    {
      id: 'build_pan_tilt',
      level: 'Build From Scratch · Servos',
      title: 'Dual-Servo Pan/Tilt Gimbal',
      desc: 'Build a smooth Pan/Tilt turret using an ESP32, 2× Servos, a Potentiometer dial, UBEC power, and a PCA9685 + 1000µF Capacitor.',
      hint1: 'Use Auto-Fix Parts to add PCA9685, 2S 18650 + UBEC, and 1000µF Cap automatically.',
      hint2: 'Wire Potentiometer SIG to an analog GPIO, PCA9685 to I2C, and both servos to CH0/CH1.',
      ubecVolt: 5.0,
      components: [
        { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 40, y: 160, scale: 1.24 },
        { id: 's_pan', type: 'servo', label: 'Pan Servo', x: 640, y: 40, scale: 1.1 },
        { id: 's_tilt', type: 'servo', label: 'Tilt Servo', x: 640, y: 190, scale: 1.1 },
        { id: 'pot1', type: 'pot', label: 'Gimbal Dial', x: 340, y: 310, scale: 1.1 }
      ],
      wires: [],
      code: `#include <Wire.h>\n#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);\nvoid setup() {\n  pwm.begin(); pwm.setPWMFreq(50);\n}\nvoid loop() {\n  pwm.setPWM(0, 0, 260); pwm.setPWM(1, 0, 390); delay(350);\n  pwm.setPWM(0, 0, 410); pwm.setPWM(1, 0, 260); delay(350);\n}`
    }
  ];

  const CHEATSHEET_ITEMS = [
    { group: 'Lifecycle & Timing', code: 'void setup() { /* runs once */ }\nvoid loop()  { /* runs forever */ }', note: 'Always initialize pinMode() and Serial.begin(115200) in setup().' },
    { group: 'Lifecycle & Timing', code: 'unsigned long prev = 0;\nif (millis() - prev >= 250) { prev = millis(); }', note: 'Non-blocking periodic timer — keeps buttons & sensors responsive.' },
    { group: 'Digital I/O', code: 'pinMode(pin, INPUT_PULLUP);\nint v = digitalRead(pin); // LOW when pressed', note: 'Internal pull-up prevents floating static noise.' },
    { group: 'Digital I/O', code: 'pinMode(13, OUTPUT);\ndigitalWrite(13, HIGH);', note: 'Drives 5V (Nano/Uno) or 3.3V (ESP32/RP2040); keep load < 20mA.' },
    { group: 'Analog & PWM', code: 'int raw = analogRead(A0);\nint out = map(raw, 0, 1023, 0, 255);\nanalogWrite(9, out);', note: 'Nano/Uno ADC is 0–1023; ESP32 ADC is 0–4095.' },
    { group: 'Math & Safety', code: 'int safeDeg = constrain(angle, 0, 180);', note: 'Clamps values strictly inside safe mechanical/mathematical limits.' },
    { group: 'Serial Plotter', code: 'Serial.print(sensorA);\nSerial.print(",");\nSerial.println(sensorB);', note: 'Open Plotter tab next to Monitor to graph multiple curves live.' }
  ];

  function loadQuizAnswers() {
    try {
      return JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) || '{}');
    } catch (_) { return {}; }
  }

  function saveQuizAnswers(map) {
    try { localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function launchChallengeInSim(ch) {
    const hwBtn = document.querySelector('#activityRail [data-workspace="hardware"]');
    if (hwBtn) hwBtn.click();
    setTimeout(() => {
      const wokwiTab = document.querySelector('[data-top-subtab="wokwi"], [data-side-subtab="wokwi"]');
      if (wokwiTab) wokwiTab.click();
      let tries = 0;
      const waitMount = () => {
        if (window.quadrupedWokwiBenchApi && typeof window.quadrupedWokwiBenchApi.loadChallenge === 'function') {
          window.quadrupedWokwiBenchApi.loadChallenge(ch);
        } else if (tries++ < 25) {
          setTimeout(waitMount, 80);
        }
      };
      waitMount();
    }, 60);
  }

  function initLearningHub() {
    const scrollPane = document.getElementById('learnScrollPane');
    const stageMount = document.getElementById('stageMount');
    const sidebarTheorySlot = document.getElementById('lhSidebarTheorySlot');
    const stageNavEl = document.getElementById('stageNav');
    if (!scrollPane || !stageMount || document.getElementById('learningHubBar')) return;

    const navBar = document.createElement('div');
    const sidebarStagesBlock = document.getElementById('sidebarLearnStagesBlock');

    navBar.id = 'learningHubBar';
    navBar.className = 'sticky top-0 z-20 min-h-[40px] bg-lab-surface/95 backdrop-blur border-b border-lab-border px-4 sm:px-6 py-1.5';

    const resumeStrip = document.createElement('div');
    resumeStrip.id = 'lhResumeStrip';
    resumeStrip.className = 'max-w-5xl mx-auto px-4 sm:px-6 pt-3';

    const hubBody = document.createElement('div');
    hubBody.id = 'learningHubBody';
    hubBody.className = 'hidden max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4';

    scrollPane.insertBefore(navBar, stageMount);
    scrollPane.insertBefore(resumeStrip, stageMount);
    scrollPane.insertBefore(hubBody, stageMount);

    const RESUME_KEY = 'quadruped_lab_resume_v1';
    function loadResumeState() {
      try {
        return JSON.parse(localStorage.getItem(RESUME_KEY) || '{}');
      } catch (_) { return {}; }
    }
    function saveResumeState(patch) {
      const next = { ...loadResumeState(), ...(patch || {}) };
      try { localStorage.setItem(RESUME_KEY, JSON.stringify(next)); } catch (_) {}
      return next;
    }

    function renderResumeStrip() {
      const res = loadResumeState();
      if (res.dismissed) {
        resumeStrip.classList.add('hidden');
        return;
      }
      resumeStrip.classList.remove('hidden');
      const bridge = window.quadrupedAppBridge;
      const appSt = bridge && bridge.getState ? bridge.getState() : null;
      const bomList = appSt && Array.isArray(appSt.bom) ? appSt.bom : [];
      const bomReady = bomList.filter(b => b.status === 'Arrived' || b.status === 'Tested ✓').length;
      const stageNum = res.stage || (appSt ? appSt.stage : 1) || 1;
      const lastLesson = res.lessonId ? THEORY_ARTICLES.find(a => a.id === res.lessonId) : null;
      const resumeTitle = lastLesson ? lastLesson.title : `Stage 0${stageNum} Hands-On Module`;

      resumeStrip.innerHTML = `
        <div class="rounded-xl bg-lab-surface border border-lab-border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-lab-accent shrink-0">Mission Control</span>
            <span class="text-lab-muted truncate">Resume: <strong class="text-white">${resumeTitle}</strong></span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <button type="button" id="lhResumeLessonBtn" class="ui-btn-primary px-2.5 py-1 text-[11px] font-semibold">Resume Lesson</button>
            <button type="button" id="lhResumeBomBtn" class="ui-btn px-2.5 py-1 text-[11px] ${bomReady === bomList.length && bomList.length > 0 ? 'text-lab-emerald border-emerald-400/50' : 'text-lab-amber'}">BOM: ${bomReady}/${bomList.length || 10} Ready</button>
            <button type="button" id="lhResumeWokwiBtn" class="ui-btn px-2.5 py-1 text-[11px]">Wokwi Bench</button>
            <button type="button" id="lhResume3dBtn" class="ui-btn px-2.5 py-1 text-[11px]">3D Studio</button>
            <button type="button" id="lhResumeDismissBtn" title="Dismiss banner" class="ui-btn px-2 py-1 text-[11px] text-lab-muted hover:text-white">✕</button>
          </div>
        </div>
      `;
      document.getElementById('lhResumeLessonBtn')?.addEventListener('click', () => {
        if (lastLesson) {
          activeLessonId = lastLesson.id;
          openTracks[lastLesson.track] = true;
          setTab('theory');
        } else {
          setTab('stages');
          if (bridge && bridge.switchStage) bridge.switchStage(stageNum, false);
        }
      });
      document.getElementById('lhResumeBomBtn')?.addEventListener('click', () => {
        if (window.quadrupedStudioShell) window.quadrupedStudioShell.setWorkspace('hardware', 'bom');
      });
      document.getElementById('lhResumeWokwiBtn')?.addEventListener('click', () => {
        if (window.quadrupedStudioShell) window.quadrupedStudioShell.setWorkspace('hardware', 'wokwi');
      });
      document.getElementById('lhResume3dBtn')?.addEventListener('click', () => {
        if (window.quadrupedStudioShell) window.quadrupedStudioShell.setWorkspace('studio3d');
      });
      document.getElementById('lhResumeDismissBtn')?.addEventListener('click', () => {
        saveResumeState({ dismissed: true });
        renderResumeStrip();
      });
    }

    let activeTab = 'stages';
    let activeLessonId = THEORY_ARTICLES[0].id;
    let searchQuery = '';
    let cheatQuery = '';
    let quizAnswers = loadQuizAnswers();
    const openTracks = { [THEORY_ARTICLES[0].track]: true };
    const revealedHints = {};

    const HUB_TABS = [
      { id: 'stages', label: 'Build Stages', icon: '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>' },
      { id: 'theory', label: `Theory (${THEORY_ARTICLES.length})`, icon: '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>' },
      { id: 'labs', label: 'Labs (6)', icon: '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/></svg>' },
      { id: 'challenges', label: `Fix-the-Circuit (${CHALLENGES.length})`, icon: '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>' },
      { id: 'cheatsheet', label: 'C++ Cheatsheet', icon: '<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>' }
    ];

    function syncSidebarLearnVisibility() {
      if (sidebarStagesBlock) sidebarStagesBlock.classList.toggle('hidden', activeTab !== 'stages');
      if (sidebarTheorySlot) sidebarTheorySlot.classList.toggle('hidden', activeTab !== 'theory');
    }

    function isLessonDone(art) {
      return art.quiz.length > 0 && art.quiz.every((q, qi) => quizAnswers[`${art.id}:${qi}`] === q.ans);
    }

    function renderNavBar() {
      const totalQ = THEORY_ARTICLES.reduce((a, art) => a + art.quiz.length, 0);
      const correctQ = THEORY_ARTICLES.reduce((a, art) => {
        return a + art.quiz.filter((q, qi) => quizAnswers[`${art.id}:${qi}`] === q.ans).length;
      }, 0);
      const doneLessons = THEORY_ARTICLES.filter(isLessonDone).length;

      navBar.innerHTML = `
        <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            ${HUB_TABS.map(t => `
              <button type="button" data-lh-tab="${t.id}" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-medium transition ${
                activeTab === t.id
                  ? 'bg-sky-500/20 border-sky-400/60 text-white font-semibold'
                  : 'bg-lab-inset border-lab-border text-lab-muted hover:text-white'
              }">${t.icon}<span>${t.label}</span></button>
            `).join('')}
          </div>
          <span id="lhMasteryBadge" class="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-lab-inset border border-lab-border text-lab-emerald">
            Mastered: ${doneLessons}/${THEORY_ARTICLES.length} · ${correctQ}/${totalQ} Checks
          </span>
        </div>
      `;

      navBar.querySelectorAll('[data-lh-tab]').forEach(btn => {
        btn.addEventListener('click', () => setTab(btn.dataset.lhTab));
      });
    }

    function renderSidebarTheory() {
      if (!sidebarTheorySlot) return;
      const q = searchQuery.trim().toLowerCase();
      const filtered = THEORY_ARTICLES.filter(art => {
        if (!q) return true;
        return `${art.title} ${art.summary} ${art.body} ${art.formula} ${art.tip || ''}`.toLowerCase().includes(q);
      });

      const doneCount = THEORY_ARTICLES.filter(isLessonDone).length;
      const masteryPct = Math.round((doneCount / THEORY_ARTICLES.length) * 100);
      const activeArt = THEORY_ARTICLES.find(a => a.id === activeLessonId) || THEORY_ARTICLES[0];
      if (activeTab === 'theory' && activeArt) {
        openTracks[activeArt.track] = true;
      }

      if (!document.getElementById('lhTheorySearch')) {
        sidebarTheorySlot.innerHTML = `
          <div class="space-y-1.5">
            <div class="flex items-center justify-between px-1">
              <span class="font-mono text-[11px] uppercase tracking-wider text-lab-muted">Zero-to-Robot Theory</span>
              <span id="lhTheoryCount" class="font-mono text-[10px] font-semibold text-lab-emerald"></span>
            </div>
            <div class="w-full h-1 rounded-full bg-lab-bg overflow-hidden">
              <div id="lhTheoryBar" class="h-full bg-lab-emerald transition-all duration-300" style="width:0%"></div>
            </div>
            <input id="lhTheorySearch" type="search" value="${searchQuery.replace(/"/g, '&quot;')}" placeholder="Search 28 theory lessons..." class="w-full bg-lab-inset border border-lab-border rounded-lg px-2 py-1 font-mono text-[11px] text-white placeholder-lab-muted/60 focus:outline-none focus:border-sky-400" />
          </div>
          <div id="lhTheoryTreeList" class="space-y-1"></div>
        `;
        const sInp = document.getElementById('lhTheorySearch');
        if (sInp) {
          sInp.addEventListener('input', e => {
            searchQuery = e.target.value;
            renderSidebarTheory();
          });
        }
      }

      const countEl = document.getElementById('lhTheoryCount');
      const barEl = document.getElementById('lhTheoryBar');
      const treeListEl = document.getElementById('lhTheoryTreeList');
      if (countEl) countEl.textContent = `${doneCount}/${THEORY_ARTICLES.length} · ${masteryPct}%`;
      if (barEl) barEl.style.width = `${masteryPct}%`;
      if (!treeListEl) return;

      treeListEl.innerHTML = `
        ${TRACKS.map((tr, ti) => {
          const trackAll = THEORY_ARTICLES.filter(a => a.track === tr.id);
          const group = filtered.filter(a => a.track === tr.id);
          if (!group.length) return '';
          const trackDone = trackAll.filter(isLessonDone).length;
          const isOpen = q ? true : Boolean(openTracks[tr.id]);
          const shortTitle = tr.label.replace(/^\d+\.\s*/, '');
          return `
            <details data-lh-track-group="${tr.id}" ${isOpen ? 'open' : ''} class="rounded-lg bg-lab-inset/60 border border-lab-border/80 overflow-hidden">
              <summary class="px-2 py-1.5 cursor-pointer flex items-center justify-between gap-1.5 select-none hover:bg-lab-inset transition text-[11px]">
                <span class="font-mono text-[11px] text-sky-300 font-semibold truncate">T${ti} · ${shortTitle}</span>
                <span class="font-mono text-[10px] text-lab-muted shrink-0">${trackDone}/${trackAll.length}</span>
              </summary>
              <div class="px-1.5 pb-1.5 pt-0.5 space-y-1 border-t border-lab-border/50">
                ${group.map(item => {
                  const num = String(THEORY_ARTICLES.indexOf(item) + 1).padStart(2, '0');
                  const isSel = activeTab === 'theory' && item.id === activeLessonId;
                  const done = isLessonDone(item);
                  return `
                    <button type="button" data-lh-select-lesson="${item.id}" class="w-full text-left px-2 py-1 rounded border text-[11px] flex items-center justify-between gap-1.5 transition ${
                      isSel
                        ? 'bg-sky-500/20 border-sky-400/60 text-white font-semibold'
                        : 'bg-lab-inset/70 border-transparent text-slate-300 hover:border-sky-400/40 hover:text-white'
                    }">
                      <span class="truncate"><span class="font-mono text-[10px] text-lab-muted mr-1">${num}</span>${item.title}</span>
                      <span data-lh-check="${item.id}" class="font-mono text-[10px] shrink-0 ${done ? 'text-emerald-400' : 'text-slate-600'}">${done ? '✓' : '○'}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </details>
          `;
        }).join('')}
        ${!filtered.length ? '<div class="text-[11px] text-lab-muted px-2 py-2 text-center">No matching lessons.</div>' : ''}
      `;

      treeListEl.querySelectorAll('[data-lh-track-group]').forEach(det => {
        det.addEventListener('toggle', () => {
          if (!searchQuery.trim()) {
            openTracks[det.dataset.lhTrackGroup] = det.open;
          }
        });
      });

      treeListEl.querySelectorAll('[data-lh-select-lesson]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeLessonId = btn.dataset.lhSelectLesson;
          const clickedArt = THEORY_ARTICLES.find(a => a.id === activeLessonId);
          if (clickedArt) openTracks[clickedArt.track] = true;
          if (activeTab !== 'theory') {
            setTab('theory');
          } else {
            renderSidebarTheory();
            renderTheory();
            scrollPane.scrollTop = 0;
          }
        });
      });
    }

    function renderTheory() {
      const q = searchQuery.trim().toLowerCase();
      const filtered = THEORY_ARTICLES.filter(art => {
        if (!q) return true;
        return `${art.title} ${art.summary} ${art.body} ${art.formula} ${art.tip || ''}`.toLowerCase().includes(q);
      });

      if (filtered.length && !filtered.some(a => a.id === activeLessonId)) {
        const titleHit = q ? filtered.find(a => a.title.toLowerCase().includes(q)) : null;
        activeLessonId = (titleHit || filtered[0]).id;
      }
      const art = THEORY_ARTICLES.find(a => a.id === activeLessonId) || filtered[0] || THEORY_ARTICLES[0];
      const activeIdx = THEORY_ARTICLES.indexOf(art);
      const trackInfo = TRACKS.find(t => t.id === art.track) || { label: art.track };
      openTracks[art.track] = true;
      saveResumeState({ lessonId: art.id, lessonTitle: art.title });
      renderResumeStrip();

      hubBody.innerHTML = `
        <article data-lh-active-lesson="${art.id}" class="max-w-4xl mx-auto rounded-2xl bg-lab-surface border border-lab-border p-5 sm:p-6 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-lab-border/70 pb-3">
            <div class="space-y-1">
              <div class="font-mono text-[11px] uppercase tracking-wider text-sky-400">
                Lesson ${String(activeIdx + 1).padStart(2, '0')} of ${THEORY_ARTICLES.length} · ${trackInfo.label}
              </div>
              <h2 class="text-xl font-bold text-white leading-tight">${art.title}</h2>
            </div>
            <code class="px-3 py-1.5 rounded-lg bg-[#090d14] border border-lab-border font-mono text-xs text-amber-300">${art.formula}</code>
          </div>

          <p class="text-sm text-sky-100 font-medium leading-relaxed">${art.summary}</p>
          <p class="text-sm text-slate-300 leading-relaxed">${art.body}</p>

          <div class="rounded-xl bg-[#090d14] border border-emerald-500/30 p-3.5 text-xs text-emerald-200/95 leading-relaxed">
            <strong class="font-mono text-[10px] uppercase text-emerald-400 block mb-1">Worked Example</strong>
            ${art.example}
          </div>

          ${art.tip ? `
            <div class="rounded-xl bg-[#0b1322] border border-sky-500/30 p-3.5 text-xs text-sky-200 leading-relaxed">
              <strong class="font-mono text-[10px] uppercase text-sky-400 block mb-1">Engineering Pro Tip</strong>
              ${art.tip}
            </div>
          ` : ''}

          <div class="pt-3 border-t border-lab-border/70 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-[11px] uppercase text-lab-accent font-semibold">Knowledge Check</span>
              <span class="font-mono text-[10px] ${isLessonDone(art) ? 'text-emerald-400 font-bold' : 'text-lab-muted'}">${isLessonDone(art) ? 'Lesson Complete ✓' : 'Answer both correctly to master lesson'}</span>
            </div>
            ${art.quiz.map((qq, qi) => {
              const key = `${art.id}:${qi}`;
              const picked = quizAnswers[key];
              return `
                <div class="rounded-xl bg-lab-inset border border-lab-border p-3.5 space-y-2">
                  <div class="text-xs text-white font-medium">${qi + 1}. ${qq.q}</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${qq.opts.map((opt, oi) => {
                      let cls = 'bg-lab-surface border-lab-border text-lab-fg hover:border-sky-400/50';
                      if (picked !== undefined) {
                        if (oi === qq.ans) cls = 'bg-emerald-950/60 border-emerald-400 text-emerald-200';
                        else if (oi === picked) cls = 'bg-rose-950/60 border-rose-400 text-rose-200';
                      }
                      return `<button type="button" data-lh-quiz="${key}" data-lh-opt="${oi}" class="px-3 py-1.5 rounded-lg border text-xs transition ${cls}">${opt}</button>`;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="pt-3 border-t border-lab-border/70 flex items-center justify-between gap-2">
            <button type="button" id="lhPrevLessonBtn" ${activeIdx <= 0 ? 'disabled' : ''} class="ui-btn px-3 py-1.5 font-mono text-xs disabled:opacity-40">← Previous Lesson</button>
            <button type="button" id="lhNextLessonBtn" ${activeIdx >= THEORY_ARTICLES.length - 1 ? 'disabled' : ''} class="ui-btn-primary px-3 py-1.5 font-mono text-xs disabled:opacity-40">Next Lesson →</button>
          </div>
        </article>
      `;

      hubBody.querySelectorAll('[data-lh-quiz]').forEach(b => b.addEventListener('click', () => {
        quizAnswers[b.dataset.lhQuiz] = Number(b.dataset.lhOpt);
        saveQuizAnswers(quizAnswers);
        renderNavBar();
        renderSidebarTheory();
        renderTheory();
      }));
      const prevBtn = document.getElementById('lhPrevLessonBtn');
      const nextBtn = document.getElementById('lhNextLessonBtn');
      if (prevBtn) prevBtn.addEventListener('click', () => {
        if (activeIdx > 0) {
          activeLessonId = THEORY_ARTICLES[activeIdx - 1].id;
          openTracks[THEORY_ARTICLES[activeIdx - 1].track] = true;
          renderSidebarTheory();
          renderTheory();
          scrollPane.scrollTop = 0;
        }
      });
      if (nextBtn) nextBtn.addEventListener('click', () => {
        if (activeIdx < THEORY_ARTICLES.length - 1) {
          activeLessonId = THEORY_ARTICLES[activeIdx + 1].id;
          openTracks[THEORY_ARTICLES[activeIdx + 1].track] = true;
          renderSidebarTheory();
          renderTheory();
          scrollPane.scrollTop = 0;
        }
      });
    }

    function renderLabs() {
      hubBody.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Lab 1: Ohm's Law & LED Resistor -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">1. Ohm’s Law & LED Current Lab</h3>
            <p class="text-xs text-lab-muted font-mono">I = (Vs − Vf) / R &nbsp;|&nbsp; P = (Vs − Vf) × I</p>
            <div class="space-y-2 text-xs font-mono">
              <label class="flex justify-between"><span>Supply Vs: <strong id="lhOhmVsLbl">5.0V</strong></span><input id="lhOhmVs" type="range" min="3.3" max="12" step="0.1" value="5.0" class="w-44 accent-sky-400"/></label>
              <label class="flex justify-between"><span>LED Drop Vf: <strong id="lhOhmVfLbl">2.0V</strong></span><input id="lhOhmVf" type="range" min="1.8" max="3.4" step="0.1" value="2.0" class="w-44 accent-amber-400"/></label>
              <label class="flex justify-between"><span>Resistor R: <strong id="lhOhmRLbl">220Ω</strong></span><input id="lhOhmR" type="range" min="10" max="2200" step="10" value="220" class="w-44 accent-emerald-400"/></label>
            </div>
            <div class="flex items-center justify-between rounded-xl bg-[#090d14] border border-lab-border p-3">
              <div>
                <div class="font-mono text-sm font-bold text-sky-300" id="lhOhmReadout">I = 13.6 mA · P = 41 mW</div>
                <div class="font-mono text-[11px]" id="lhOhmStatus">SAFE — Optimal LED brightness</div>
              </div>
              <div id="lhOhmLedOrb" class="w-9 h-9 rounded-full border-2 border-slate-600 transition-all"></div>
            </div>
          </section>

          <!-- Lab 2: PWM & Servo Pulse -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">2. PWM & 50 Hz Servo Pulse Lab</h3>
            <p class="text-xs text-lab-muted font-mono">Period = 20,000 µs (50 Hz) | PCA9685 ticks = 150..520</p>
            <label class="flex justify-between font-mono text-xs"><span>Servo Angle: <strong id="lhPwmAngLbl">90°</strong></span><input id="lhPwmAng" type="range" min="0" max="180" value="90" class="w-48 accent-orange-400"/></label>
            <div id="lhPwmReadout" class="font-mono text-xs text-amber-300">Pulse Width: 1500 µs (Duty 7.5%) · PCA Tick: 335</div>
            <canvas id="lhPwmCanvas" class="w-full h-28 rounded-xl bg-[#090d14] border border-lab-border block"></canvas>
          </section>

          <!-- Lab 3: I2C Packet Explorer -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">3. I2C Protocol Bus Explorer</h3>
            <p class="text-xs text-lab-muted font-mono">START → 7-Bit Slave Addr → W(0) → ACK → Data Byte → STOP</p>
            <div class="flex flex-wrap gap-2 font-mono text-xs">
              <select id="lhI2cAddr" class="bg-lab-inset border border-lab-border rounded px-2 py-1 text-white">
                <option value="0x40">PCA9685 (0x40)</option>
                <option value="0x68">MPU6050 IMU (0x68)</option>
                <option value="0x27">LCD 16×2 (0x27)</option>
              </select>
              <label class="flex items-center gap-1.5">Byte:<input id="lhI2cByte" type="range" min="0" max="255" value="85" class="w-28 accent-yellow-400"/><span id="lhI2cByteHex" class="text-yellow-300">0x55</span></label>
            </div>
            <div id="lhI2cFrameText" class="font-mono text-[11px] text-emerald-300">Frame: Addr 0x40 (1000000) + W(0) → ACK · Data 0x55 (01010101)</div>
            <canvas id="lhI2cCanvas" class="w-full h-28 rounded-xl bg-[#090d14] border border-lab-border block"></canvas>
          </section>

          <!-- Lab 4: 2-DOF Inverse Kinematics Leg -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">4. 2-DOF Inverse Kinematics Leg Lab</h3>
            <p class="text-xs text-lab-muted font-mono">L1 = 55mm Thigh · L2 = 55mm Shin · Law of Cosines</p>
            <div class="space-y-1.5 font-mono text-xs">
              <label class="flex justify-between"><span>Foot X: <strong id="lhIkXLbl">20 mm</strong></span><input id="lhIkX" type="range" min="-70" max="70" value="20" class="w-44 accent-sky-400"/></label>
              <label class="flex justify-between"><span>Foot Y (Depth): <strong id="lhIkYLbl">80 mm</strong></span><input id="lhIkY" type="range" min="35" max="105" value="80" class="w-44 accent-emerald-400"/></label>
            </div>
            <div id="lhIkReadout" class="font-mono text-xs text-sky-300">Thigh θ1: 118.9° · Knee θ2: 96.4° · r = 82.5mm</div>
            <canvas id="lhIkCanvas" class="w-full h-36 rounded-xl bg-[#090d14] border border-lab-border block"></canvas>
          </section>

          <!-- Lab 5: Servo Torque & Leg Sizing Calculator -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">5. Servo Torque & Leg-Length Sizing Lab</h3>
            <p class="text-xs text-lab-muted font-mono">τ_req = (Mass_kg / SupportLegs) × Reach_cm</p>
            <div class="space-y-1.5 font-mono text-xs">
              <label class="flex justify-between"><span>Robot Mass: <strong id="lhTorqMassLbl">0.90 kg</strong></span><input id="lhTorqMass" type="range" min="0.2" max="4.0" step="0.1" value="0.9" class="w-44 accent-sky-400"/></label>
              <label class="flex justify-between"><span>Moment Arm: <strong id="lhTorqLenLbl">6.0 cm</strong></span><input id="lhTorqLen" type="range" min="2" max="18" step="0.5" value="6.0" class="w-44 accent-amber-400"/></label>
              <div class="flex flex-wrap gap-2 pt-1">
                <select id="lhTorqLegs" class="bg-lab-inset border border-lab-border rounded px-2 py-1 text-white">
                  <option value="2">2 Legs Supporting (Trot)</option>
                  <option value="3">3 Legs Supporting (Creep)</option>
                  <option value="4">4 Legs Standing</option>
                </select>
                <select id="lhTorqServo" class="bg-lab-inset border border-lab-border rounded px-2 py-1 text-white">
                  <option value="2.2">MG90S (2.2 kg·cm)</option>
                  <option value="10.0">MG996R (10.0 kg·cm)</option>
                  <option value="20.0">DS3218 (20.0 kg·cm)</option>
                </select>
              </div>
            </div>
            <div class="rounded-xl bg-[#090d14] border border-lab-border p-3 space-y-1.5">
              <div id="lhTorqReadout" class="font-mono text-xs text-sky-300">Required: 2.70 kg·cm · Margin: 0.81×</div>
              <div id="lhTorqStatus" class="font-mono text-[11px] text-rose-400 font-bold">STALL RISK — Exceeds MG90S rating!</div>
              <div class="w-full h-2 rounded-full bg-lab-inset overflow-hidden"><div id="lhTorqBar" class="h-full bg-rose-500 transition-all" style="width:100%"></div></div>
            </div>
          </section>

          <!-- Lab 6: Sensor Noise & Low-Pass Filter Lab -->
          <section class="rounded-2xl bg-lab-surface border border-lab-border p-4 space-y-3">
            <h3 class="text-sm font-bold text-white">6. Sensor Noise & Low-Pass Filter Lab</h3>
            <p class="text-xs text-lab-muted font-mono">y = α·x + (1 − α)·y_prev (Smoothness vs. Phase Lag)</p>
            <div class="space-y-1.5 font-mono text-xs">
              <label class="flex justify-between"><span>Noise Level: <strong id="lhFiltNoiseLbl">Medium</strong></span><input id="lhFiltNoise" type="range" min="0.05" max="0.6" step="0.05" value="0.3" class="w-44 accent-amber-400"/></label>
              <label class="flex justify-between"><span>Filter α: <strong id="lhFiltAlphaLbl">0.20</strong></span><input id="lhFiltAlpha" type="range" min="0.04" max="0.95" step="0.02" value="0.20" class="w-44 accent-sky-400"/></label>
            </div>
            <div id="lhFiltReadout" class="font-mono text-[11px] text-emerald-300">Amber: Raw Noisy Sensor · Cyan: Filtered Output (α = 0.20)</div>
            <canvas id="lhFiltCanvas" class="w-full h-32 rounded-xl bg-[#090d14] border border-lab-border block"></canvas>
          </section>
        </div>
      `;

      const updOhm = () => {
        const vs = Number(document.getElementById('lhOhmVs').value);
        const vf = Number(document.getElementById('lhOhmVf').value);
        const r = Number(document.getElementById('lhOhmR').value);
        document.getElementById('lhOhmVsLbl').textContent = `${vs.toFixed(1)}V`;
        document.getElementById('lhOhmVfLbl').textContent = `${vf.toFixed(1)}V`;
        document.getElementById('lhOhmRLbl').textContent = `${r}Ω`;
        const vdrop = Math.max(0, vs - vf);
        const iMa = (vdrop / r) * 1000;
        const pMw = vdrop * iMa;
        document.getElementById('lhOhmReadout').textContent = `I = ${iMa.toFixed(1)} mA · P = ${pMw.toFixed(0)} mW`;
        const st = document.getElementById('lhOhmStatus');
        const orb = document.getElementById('lhOhmLedOrb');
        if (vs <= vf) {
          st.textContent = 'BELOW Vf — LED stays OFF';
          st.className = 'font-mono text-[11px] text-slate-400';
          orb.style.background = '#1e293b'; orb.style.boxShadow = 'none';
        } else if (iMa > 30) {
          st.textContent = `OVER-CURRENT (${iMa.toFixed(0)}mA > 30mA) — LED BURNOUT!`;
          st.className = 'font-mono text-[11px] text-rose-400 font-bold';
          orb.style.background = '#ef4444'; orb.style.boxShadow = '0 0 24px #ef4444';
        } else {
          st.textContent = 'SAFE — Optimal LED current (< 30mA)';
          st.className = 'font-mono text-[11px] text-emerald-400';
          const alpha = Math.min(1, iMa / 20);
          orb.style.background = `rgba(239,68,68,${0.25 + 0.75 * alpha})`;
          orb.style.boxShadow = `0 0 ${Math.round(6 + 18 * alpha)}px rgba(239,68,68,${alpha})`;
        }
      };

      const updPwm = () => {
        const ang = Number(document.getElementById('lhPwmAng').value);
        const us = Math.round(500 + (ang / 180) * 2000);
        const tick = Math.round(150 + (ang / 180) * (520 - 150));
        const duty = ((us / 20000) * 100).toFixed(1);
        document.getElementById('lhPwmAngLbl').textContent = `${ang}°`;
        document.getElementById('lhPwmReadout').textContent = `Pulse Width: ${us} µs (Duty ${duty}%) · PCA Tick: ${tick}`;
        const cv = document.getElementById('lhPwmCanvas');
        const w = cv.width = cv.clientWidth || 400;
        const h = cv.height = cv.clientHeight || 110;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#090d14'; ctx.fillRect(0, 0, w, h);
        const hiFrac = us / 4000; // exaggerate width so 500..2500us clearly animates across half-frame
        const pw = Math.max(12, Math.min(w - 40, hiFrac * (w - 60)));
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(16, h - 22);
        ctx.lineTo(32, h - 22);
        ctx.lineTo(32, 22);
        ctx.lineTo(32 + pw, 22);
        ctx.lineTo(32 + pw, h - 22);
        ctx.lineTo(w - 16, h - 22);
        ctx.stroke();
        ctx.fillStyle = '#fed7aa'; ctx.font = '11px monospace';
        ctx.fillText(`${us} µs HIGH`, 36, 42);
      };

      const updI2c = () => {
        const addr = parseInt(document.getElementById('lhI2cAddr').value, 16);
        const byteVal = Number(document.getElementById('lhI2cByte').value);
        const hex = '0x' + byteVal.toString(16).toUpperCase().padStart(2, '0');
        const bits7 = addr.toString(2).padStart(7, '0');
        const bits8 = byteVal.toString(2).padStart(8, '0');
        document.getElementById('lhI2cByteHex').textContent = hex;
        document.getElementById('lhI2cFrameText').textContent = `Frame: Addr 0x${addr.toString(16).toUpperCase()} (${bits7}) + W(0) → ACK · Data ${hex} (${bits8})`;
        const cv = document.getElementById('lhI2cCanvas');
        const w = cv.width = cv.clientWidth || 400;
        const h = cv.height = cv.clientHeight || 110;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#090d14'; ctx.fillRect(0, 0, w, h);
        const stream = [1, 0, ...bits7.split('').map(Number), 0, 0, ...bits8.split('').map(Number), 0, 1];
        const step = (w - 44) / stream.length;
        ctx.font = '10px monospace';
        ctx.fillStyle = '#4ade80'; ctx.fillText('SCL', 6, 32);
        ctx.fillStyle = '#facc15'; ctx.fillText('SDA', 6, 82);
        // SCL pulses
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.6; ctx.beginPath();
        stream.forEach((_, i) => {
          const x = 36 + i * step;
          ctx.moveTo(x, 42); ctx.lineTo(x + step * 0.3, 42);
          ctx.lineTo(x + step * 0.3, 18); ctx.lineTo(x + step * 0.7, 18);
          ctx.lineTo(x + step * 0.7, 42); ctx.lineTo(x + step, 42);
        });
        ctx.stroke();
        // SDA wave
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.beginPath();
        stream.forEach((b, i) => {
          const x = 36 + i * step;
          const y = b ? 62 : 92;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          ctx.lineTo(x + step, y);
        });
        ctx.stroke();
      };

      const updIk = () => {
        const L1 = 55, L2 = 55;
        const x = Number(document.getElementById('lhIkX').value);
        const y = Number(document.getElementById('lhIkY').value);
        document.getElementById('lhIkXLbl').textContent = `${x} mm`;
        document.getElementById('lhIkYLbl').textContent = `${y} mm`;
        let r = Math.hypot(x, y);
        if (r > L1 + L2 - 0.5) r = L1 + L2 - 0.5;
        const cosK = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2)));
        const kneeInt = Math.acos(cosK);
        const baseA = Math.atan2(y, x);
        const cosOff = Math.max(-1, Math.min(1, (L1 * L1 + r * r - L2 * L2) / (2 * L1 * r)));
        const thighA = baseA - Math.acos(cosOff);
        const kneeWorldA = thighA + (Math.PI - kneeInt);
        document.getElementById('lhIkReadout').textContent =
          `Thigh θ1: ${((thighA * 180) / Math.PI).toFixed(1)}° · Knee θ2: ${((kneeInt * 180) / Math.PI).toFixed(1)}° · Reach r = ${r.toFixed(1)}mm`;

        const cv = document.getElementById('lhIkCanvas');
        const w = cv.width = cv.clientWidth || 400;
        const h = cv.height = cv.clientHeight || 140;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#090d14'; ctx.fillRect(0, 0, w, h);
        const ox = w / 2, oy = 18;
        const kx = ox + Math.cos(thighA) * L1 * 1.05;
        const ky = oy + Math.sin(thighA) * L1 * 1.05;
        const fx = kx + Math.cos(kneeWorldA) * L2 * 1.05;
        const fy = ky + Math.sin(kneeWorldA) * L2 * 1.05;
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(kx, ky); ctx.stroke();
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(kx, ky, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(fx, fy, 5, 0, Math.PI * 2); ctx.fill();
      };

      const updTorq = () => {
        const mass = Number(document.getElementById('lhTorqMass').value);
        const len = Number(document.getElementById('lhTorqLen').value);
        const legs = Number(document.getElementById('lhTorqLegs').value);
        const rating = Number(document.getElementById('lhTorqServo').value);
        document.getElementById('lhTorqMassLbl').textContent = `${mass.toFixed(2)} kg`;
        document.getElementById('lhTorqLenLbl').textContent = `${len.toFixed(1)} cm`;
        const req = (mass / legs) * len;
        const margin = rating / Math.max(0.01, req);
        const pct = Math.min(100, Math.round((req / rating) * 100));
        document.getElementById('lhTorqReadout').textContent =
          `Required: ${req.toFixed(2)} kg·cm · Servo: ${rating.toFixed(1)} kg·cm (${margin.toFixed(2)}× margin)`;
        const st = document.getElementById('lhTorqStatus');
        const bar = document.getElementById('lhTorqBar');
        bar.style.width = `${pct}%`;
        if (margin >= 2.0) {
          st.textContent = 'SAFE (≥ 2× Margin) — Cool dynamic motion';
          st.className = 'font-mono text-[11px] text-emerald-400';
          bar.className = 'h-full bg-emerald-400 transition-all';
        } else if (margin >= 1.1) {
          st.textContent = 'BORDERLINE — Will hold static pose, may sag during trot';
          st.className = 'font-mono text-[11px] text-amber-300 font-semibold';
          bar.className = 'h-full bg-amber-400 transition-all';
        } else {
          st.textContent = 'STALL RISK — Shorten legs, lighten chassis, or upgrade servo!';
          st.className = 'font-mono text-[11px] text-rose-400 font-bold';
          bar.className = 'h-full bg-rose-500 transition-all';
        }
      };

      const updFilt = () => {
        const noise = Number(document.getElementById('lhFiltNoise').value);
        const alpha = Number(document.getElementById('lhFiltAlpha').value);
        document.getElementById('lhFiltNoiseLbl').textContent = noise > 0.35 ? 'High' : noise > 0.15 ? 'Medium' : 'Low';
        document.getElementById('lhFiltAlphaLbl').textContent = alpha.toFixed(2);
        document.getElementById('lhFiltReadout').textContent = `Amber: Raw Noisy Sensor · Cyan: Filtered Output (α = ${alpha.toFixed(2)})`;
        const cv = document.getElementById('lhFiltCanvas');
        const w = cv.width = cv.clientWidth || 400;
        const h = cv.height = cv.clientHeight || 120;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#090d14'; ctx.fillRect(0, 0, w, h);

        const N = 80;
        const raw = [];
        const filt = [];
        let yPrev = 0.5;
        for (let i = 0; i < N; i++) {
          const base = i > 35 ? 0.72 : 0.28;
          const jitter = Math.sin(i * 1.9) * noise * 0.5 + Math.cos(i * 3.1) * noise * 0.35;
          const rVal = Math.max(0.05, Math.min(0.95, base + jitter));
          raw.push(rVal);
          yPrev = alpha * rVal + (1 - alpha) * yPrev;
          filt.push(yPrev);
        }

        const drawCurve = (arr, color, lw) => {
          ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath();
          arr.forEach((v, i) => {
            const px = (i / (N - 1)) * (w - 20) + 10;
            const py = h - 12 - v * (h - 24);
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.stroke();
        };
        drawCurve(raw, 'rgba(251,191,36,0.75)', 1.4);
        drawCurve(filt, '#38bdf8', 2.4);
      };

      ['lhOhmVs', 'lhOhmVf', 'lhOhmR'].forEach(id => document.getElementById(id).addEventListener('input', updOhm));
      document.getElementById('lhPwmAng').addEventListener('input', updPwm);
      ['lhI2cAddr', 'lhI2cByte'].forEach(id => document.getElementById(id).addEventListener('input', updI2c));
      ['lhIkX', 'lhIkY'].forEach(id => document.getElementById(id).addEventListener('input', updIk));
      ['lhTorqMass', 'lhTorqLen', 'lhTorqLegs', 'lhTorqServo'].forEach(id => document.getElementById(id).addEventListener('input', updTorq));
      ['lhFiltNoise', 'lhFiltAlpha'].forEach(id => document.getElementById(id).addEventListener('input', updFilt));
      updOhm(); updPwm(); updI2c(); updIk(); updTorq(); updFilt();
    }

    function renderChallenges() {
      hubBody.innerHTML = `
        <div class="rounded-2xl bg-lab-surface border border-lab-border p-4">
          <h2 class="text-lg font-bold text-white">Hands-On "Fix-the-Circuit" Simulator Labs</h2>
          <p class="text-xs text-lab-muted">Launch broken real-world scenarios directly inside the Wokwi Bench, inspect the fault, fix the wiring or parts, and grade your solution.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${CHALLENGES.map(ch => `
            <div class="rounded-2xl bg-lab-surface border border-lab-border p-4 flex flex-col justify-between gap-3">
              <div class="space-y-1.5">
                <span class="font-mono text-[10px] uppercase text-amber-300">${ch.level}</span>
                <h3 class="text-base font-bold text-white">${ch.title}</h3>
                <p class="text-xs text-lab-muted leading-relaxed">${ch.desc}</p>
                ${revealedHints[ch.id] ? `
                  <div class="rounded-lg bg-[#090d14] border border-sky-500/30 p-2 text-[11px] text-sky-200 space-y-1">
                    <div><strong>Hint 1:</strong> ${ch.hint1}</div>
                    ${revealedHints[ch.id] >= 2 ? `<div><strong>Hint 2:</strong> ${ch.hint2}</div>` : ''}
                  </div>
                ` : ''}
              </div>
              <div class="flex items-center justify-between gap-2 pt-2 border-t border-lab-border/70">
                <button type="button" data-lh-hint="${ch.id}" class="ui-btn px-2.5 py-1 font-mono text-[11px]">${revealedHints[ch.id] ? 'Next Hint' : 'Show Hint'}</button>
                <button type="button" data-lh-launch="${ch.id}" class="ui-btn-primary px-3 py-1 font-mono text-xs font-semibold">Launch in Simulator →</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      hubBody.querySelectorAll('[data-lh-hint]').forEach(btn => btn.addEventListener('click', () => {
        const id = btn.dataset.lhHint;
        revealedHints[id] = Math.min(2, (revealedHints[id] || 0) + 1);
        renderChallenges();
      }));
      hubBody.querySelectorAll('[data-lh-launch]').forEach(btn => btn.addEventListener('click', () => {
        const ch = CHALLENGES.find(c => c.id === btn.dataset.lhLaunch);
        if (ch) launchChallengeInSim(ch);
      }));
    }

    function updateCheatGrid() {
      const grid = document.getElementById('lhCheatGrid');
      if (!grid) return;
      const q = cheatQuery.trim().toLowerCase();
      const filtered = CHEATSHEET_ITEMS.filter(it => !q || `${it.group} ${it.code} ${it.note}`.toLowerCase().includes(q));
      grid.innerHTML = filtered.length ? filtered.map(it => `
        <div class="rounded-xl bg-lab-surface border border-lab-border p-3.5 space-y-2">
          <div class="font-mono text-[10px] uppercase text-sky-400">${it.group}</div>
          <pre class="rounded-lg bg-lab-bg border border-lab-border p-2.5 font-mono text-[11px] text-emerald-300 overflow-x-auto">${it.code.replace(/</g, '&lt;')}</pre>
          <div class="text-xs text-lab-muted">${it.note}</div>
        </div>
      `).join('') : `<div class="col-span-full text-xs text-lab-muted p-4 text-center">No syntax items match "${cheatQuery.replace(/</g, '&lt;')}".</div>`;
    }

    function renderCheatsheet() {
      if (!document.getElementById('lhCheatSearch') || !document.getElementById('lhCheatGrid')) {
        hubBody.innerHTML = `
          <div class="rounded-2xl bg-lab-surface border border-lab-border p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-bold text-white">Arduino & ESP32 C++ Quick Reference</h2>
              <p class="text-xs text-lab-muted">Common patterns for non-blocking loops, digital inputs, analog scaling, and plotting.</p>
            </div>
            <input id="lhCheatSearch" type="search" value="${cheatQuery.replace(/"/g, '&quot;')}" placeholder="Search syntax (e.g. millis, map, INPUT)..." class="w-60 bg-lab-inset border border-lab-border rounded-lg px-3 py-1.5 font-mono text-xs text-white focus:outline-none focus:border-lab-accent" />
          </div>
          <div id="lhCheatGrid" class="grid grid-cols-1 md:grid-cols-2 gap-3"></div>
        `;
        const inp = document.getElementById('lhCheatSearch');
        if (inp) {
          inp.addEventListener('input', e => {
            cheatQuery = e.target.value;
            updateCheatGrid();
          });
        }
      } else {
        const inp = document.getElementById('lhCheatSearch');
        if (inp && inp.value !== cheatQuery) inp.value = cheatQuery;
      }
      updateCheatGrid();
    }

    function setTab(tabId) {
      activeTab = tabId;
      renderNavBar();
      syncSidebarLearnVisibility();
      renderSidebarTheory();
      stageMount.classList.toggle('hidden', tabId !== 'stages');
      hubBody.classList.toggle('hidden', tabId === 'stages');
      if (tabId === 'theory') renderTheory();
      else if (tabId === 'labs') renderLabs();
      else if (tabId === 'challenges') renderChallenges();
      else if (tabId === 'cheatsheet') renderCheatsheet();
      scrollPane.scrollTop = 0;
      window.dispatchEvent(new CustomEvent('quadruped:learn-tab-changed', { detail: { tab: tabId } }));
    }

    if (stageNavEl) {
      stageNavEl.addEventListener('click', (e) => {
        if (e.target.closest('button') && activeTab !== 'stages') {
          setTab('stages');
        }
      });
    }

    window.addEventListener('quadruped:stage-rendered', e => {
      if (e.detail && e.detail.stage) saveResumeState({ stage: e.detail.stage.num });
      renderResumeStrip();
    });
    window.addEventListener('quadruped:bom-updated', renderResumeStrip);

    renderNavBar();
    renderResumeStrip();
    syncSidebarLearnVisibility();
    renderSidebarTheory();
    window.quadrupedLearningHub = {
      setTab,
      selectLesson: (id) => {
        const found = THEORY_ARTICLES.find(a => a.id === id);
        if (found) {
          activeLessonId = id;
          openTracks[found.track] = true;
          if (activeTab !== 'theory') setTab('theory');
          else {
            renderSidebarTheory();
            renderTheory();
          }
        }
      },
      getActiveTab: () => activeTab,
      getTracks: () => TRACKS,
      getArticles: () => THEORY_ARTICLES,
      getChallenges: () => CHALLENGES,
      getCheatsheet: () => CHEATSHEET_ITEMS,
      openCheatsheetWithQuery: (q) => {
        cheatQuery = q || '';
        if (activeTab !== 'cheatsheet') setTab('cheatsheet');
        else renderCheatsheet();
      },
      resetQuizProgress: () => {
        quizAnswers = {};
        saveQuizAnswers(quizAnswers);
        renderNavBar();
        renderSidebarTheory();
        if (activeTab === 'theory') renderTheory();
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(initLearningHub, 40));
  } else {
    setTimeout(initLearningHub, 40);
  }
})();
