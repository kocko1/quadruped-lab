// Component Datasheet Guides, Dynamic C++ Sketch Explainer & Electrical Fault Coach

export const COMPONENT_GUIDES = {
  esp32: {
    title: 'ESP32 DevKit V1 (3.3V Dual-Core MCU)',
    summary: '32-bit Xtensa LX6 microcontroller running at 240 MHz with Wi-Fi, Bluetooth, 12-bit ADCs, and flexible PWM/I2C matrix.',
    physics: 'Runs internally at 3.3V logic. Its AMS1117 regulator converts 5V from USB/VIN down to 3.3V (max ~500mA). Never draw high motor stall currents from 3V3 or GPIO pins (max 40mA per pin, 12–20mA safe).',
    pins: [
      ['VIN / 5V', '5V regulated/USB power input'],
      ['3V3', '3.3V regulated output (logic only)'],
      ['D21 / D22', 'Default Hardware I2C bus (SDA / SCL)'],
      ['D34 / D35 / VP / VN', 'Input-only 12-bit ADC channels (0–4095)'],
      ['D2', 'Onboard blue LED (LED_BUILTIN = 2)']
    ],
    mistake: 'Powering servos directly from ESP32 3V3/VIN causes voltage sag below 2.6V, triggering an instant Brownout Detector Reset.',
    snippet: `void setup() {\n  Serial.begin(115200);\n  pinMode(2, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(2, HIGH);\n  delay(250);\n  digitalWrite(2, LOW);\n  delay(250);\n}`
  },
  arduino_nano: {
    title: 'Arduino Nano (ATmega328P · 5V MCU)',
    summary: 'Compact 5V AVR breadboard-friendly microcontroller with 14 digital pins (6 hardware PWM) and 8 analog inputs.',
    physics: 'Runs at 5.0V (16 MHz clock). Analog pins read 10-bit resolution (0–1023, ~4.9mV per step). Pins A4 (SDA) and A5 (SCL) form the hardware I2C bus.',
    pins: [
      ['5V / VIN', '5V logic rail / 7–12V raw VIN input'],
      ['3,5,6,9,10,11', '8-bit hardware PWM pins (~490/980 Hz)'],
      ['A4 / A5', 'Hardware I2C Data (SDA) / Clock (SCL)'],
      ['13', 'Onboard LED_BUILTIN']
    ],
    mistake: 'Connecting unshifted 5V outputs directly to a 3.3V sensor (like MPU6050 logic) without a regulator or level shifter.',
    snippet: `void setup() {\n  Serial.begin(115200);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(300);\n  digitalWrite(13, LOW);\n  delay(300);\n}`
  },
  arduino_uno: {
    title: 'Arduino Uno R3 (ATmega328P · 5V MCU)',
    summary: 'Classic 5V AVR prototyping board with standard shield headers, USB-Serial bridge, and 10-bit ADC.',
    physics: 'Shares the same ATmega328P chip as the Nano. Digital pins source up to 20mA continuous cleanly; use a series resistor on LEDs.',
    pins: [
      ['5V / 3.3V', 'Regulated 5V and auxiliary 3.3V rails'],
      ['A4 / A5', 'I2C SDA / SCL (mirrored on top A4.2/A5.2)'],
      ['D3,5,6,9,10,11', 'Hardware PWM outputs'],
      ['A0–A5', '10-bit ADC channels']
    ],
    mistake: 'Forgetting a shared GND wire when powering external motors or servos from an external battery/UBEC.',
    snippet: `void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(500);\n  digitalWrite(13, LOW);\n  delay(500);\n}`
  },
  arduino_mega: {
    title: 'Arduino Mega 2560 (54 Digital I/O · 16 Analog)',
    summary: 'High-pin-count 5V AVR board ideal for complex multi-sensor robots, 3D printers, and parallel buses.',
    physics: 'Includes 4 hardware UARTs, pins 2–13 + 44–46 PWM, and dedicated SDA/SCL pins on digital pins 20 & 21.',
    pins: [
      ['20 (SDA) / 21 (SCL)', 'Hardware I2C bus'],
      ['2–13', 'Hardware PWM outputs'],
      ['A0–A15', '16 Analog inputs (0–1023)']
    ],
    mistake: 'Expecting Uno/Nano A4/A5 to act as I2C on the Mega (Mega uses SDA/SCL pins 20 & 21).',
    snippet: `void setup() {\n  Serial.begin(115200);\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(200);\n  digitalWrite(13, LOW);\n  delay(200);\n}`
  },
  nano_rp2040: {
    title: 'Arduino Nano RP2040 Connect (3.3V Dual Cortex-M0+)',
    summary: 'Dual-core 133 MHz RP2040 microcontroller with Wi-Fi, BLE, and onboard IMU in the Nano footprint.',
    physics: 'Strictly 3.3V I/O logic! Do not feed 5V into GPIO pins. I2C defaults to A4 (SDA) and A5 (SCL).',
    pins: [
      ['3.3V', '3.3V logic power rail'],
      ['A4 / A5', 'I2C SDA / SCL'],
      ['D13', 'Onboard LED']
    ],
    mistake: 'Supplying 5V sensor signals into 3.3V-only RP2040 GPIO pins.',
    snippet: `void setup() {\n  pinMode(13, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(13, HIGH);\n  delay(150);\n  digitalWrite(13, LOW);\n  delay(150);\n}`
  },
  pca9685: {
    title: 'PCA9685 16-Channel 12-Bit PWM Servo Driver',
    summary: 'Dedicated I2C PWM controller chip that generates jitter-free 50 Hz servo pulses for up to 16 servos using only 2 MCU pins.',
    physics: 'Instead of keeping your MCU busy timing 12–16 servo pulses, the PCA9685 runs an internal 25 MHz oscillator divided to 50 Hz (20ms period) with 4096 ticks/cycle. Servo V+ screw terminal is completely isolated from the VCC logic chip rail!',
    pins: [
      ['VCC / GND', '3.3V or 5V chip logic power'],
      ['SDA / SCL', 'I2C Data & Clock (Default 0x40)'],
      ['V+ / GND_PWR', 'External 5V–6V UBEC high-current servo rail'],
      ['CHn_PWM/V+/GND', '3-pin servo header output (150–520 ticks)']
    ],
    mistake: 'Connecting V+ (servo motor power) and leaving out VCC, or swapping SDA and SCL.',
    snippet: `#include <Wire.h>\n#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);\nvoid setup() {\n  pwm.begin();\n  pwm.setPWMFreq(50);\n}\nvoid loop() {\n  pwm.setPWM(0, 0, 200);\n  delay(500);\n  pwm.setPWM(0, 0, 450);\n  delay(500);\n}`
  },
  servo: {
    title: 'MG90S Metal-Gear Micro Servo (180°)',
    summary: 'Closed-loop DC geared actuator driven by a 50 Hz PWM signal encoding target shaft angle.',
    physics: 'Inside the casing: DC motor + gearbox + potentiometer attached to the output shaft + comparator circuit. A 1000µs pulse (~0°) or 2000µs pulse (~180°) sets the target; the error drives the internal H-bridge until pot feedback matches! Stall current hits 700mA+ each.',
    pins: [
      ['PWM (Orange)', '50 Hz control pulse (500–2500 µs)'],
      ['V+ (Red)', '4.8V–6.0V ONLY (burns at 7.4V!)'],
      ['GND (Brown)', 'Common Ground return']
    ],
    mistake: 'Feeding 7.4V (raw 2S Li-Ion) burns the internal control IC; powering from MCU 5V triggers brownouts.',
    snippet: `#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); }\nvoid loop() {\n  s.write(30); delay(500);\n  s.write(150); delay(500);\n}`
  },
  stepper: {
    title: 'Bipolar Stepper Motor (NEMA 17)',
    summary: 'Brushless synchronous motor dividing a full 360° rotation into 200 precise 1.8° magnetic steps.',
    physics: 'Two isolated coils (A+/A-, B+/B-) are energized in quadrature sequence to advance the toothed rotor step-by-step with open-loop repeatability.',
    pins: [
      ['A+ / A-', 'Phase Coil A terminals'],
      ['B+ / B-', 'Phase Coil B terminals']
    ],
    mistake: 'Attempting to drive stepper coils directly from MCU GPIO pins instead of an H-bridge/driver stage.',
    snippet: `#include <Stepper.h>\nStepper stp(200, 8, 9, 10, 11);\nvoid setup() { stp.setSpeed(60); }\nvoid loop() {\n  stp.step(50);\n  delay(400);\n}`
  },
  mpu6050: {
    title: 'MPU6050 6-Axis IMU (Gyroscope + Accelerometer)',
    summary: 'MEMS inertial measurement unit communicating roll/pitch rates and 3D acceleration over I2C (0x68).',
    physics: 'Microscopic silicon springs deflect under acceleration (measured as capacitance change) while vibrating Coriolis elements measure angular velocity (deg/s).',
    pins: [
      ['VCC / GND', '3.3V–5V (board has LDO) & Common GND'],
      ['SDA / SCL', 'I2C bus (default address 0x68)']
    ],
    mistake: 'Swapping SDA/SCL or forgetting to call mpu.initialize() in setup().',
    snippet: `#include <Wire.h>\n#include <MPU6050.h>\nMPU6050 mpu;\nvoid setup() {\n  Serial.begin(115200);\n  mpu.initialize();\n  Serial.println(mpu.testConnection() ? "IMU OK" : "ERR");\n}\nvoid loop() { delay(500); }`
  },
  ultrasonic: {
    title: 'HC-SR04 Ultrasonic Distance Sensor',
    summary: 'Measures distance (2 cm – 400 cm) by timing a 40 kHz sound echo bounce.',
    physics: 'Triggering TRIG HIGH for 10 µs emits an 8-cycle 40 kHz ultrasonic chirp. ECHO stays HIGH for the round-trip travel time t. Distance = (t × 0.0343 cm/µs) / 2 ≈ t / 58.',
    pins: [
      ['VCC / GND', '5V power & Common GND'],
      ['TRIG', '10µs digital trigger output from MCU'],
      ['ECHO', 'Pulse-width return measured with pulseIn()']
    ],
    mistake: 'Measuring round-trip duration without dividing by 2 (gives 2× true distance).',
    snippet: `void setup() {\n  Serial.begin(115200);\n  pinMode(7, OUTPUT); pinMode(8, INPUT);\n}\nvoid loop() {\n  digitalWrite(7, LOW); delayMicroseconds(2);\n  digitalWrite(7, HIGH); delayMicroseconds(10);\n  digitalWrite(7, LOW);\n  Serial.println(pulseIn(8, HIGH) / 58);\n  delay(200);\n}`
  },
  led: {
    title: '5mm LED (Light-Emitting Diode)',
    summary: 'Semiconductor diode emitting light when forward-biased (~1.8V–3.2V drop depending on color).',
    physics: 'Because a diode above its forward voltage Vf conducts exponentially, current explodes unless limited by a series resistor: R = (V_supply − Vf) / I_target. With 5V, Vf=2V, I=15mA → R = 3V / 0.015A = 200Ω (~220Ω).',
    pins: [
      ['A (Anode, longer)', 'Positive side via resistor to GPIO/VCC'],
      ['C (Cathode, flat edge)', 'Negative side to GND']
    ],
    mistake: 'Omitting the 220Ω current-limiting resistor or wiring Anode and Cathode backwards.',
    snippet: `void setup() { pinMode(2, OUTPUT); }\nvoid loop() {\n  digitalWrite(2, HIGH); delay(300);\n  digitalWrite(2, LOW); delay(300);\n}`
  },
  rgb_led: {
    title: 'Common-Cathode 5mm RGB LED',
    summary: 'Combines Red, Green, and Blue diodes sharing one GND pin so PWM mixes millions of colors.',
    physics: 'Three separate semiconductor dies inside one epoxy lens. Varying PWM duty cycle (`analogWrite(pin, 0..255)`) controls perceived brightness of R, G, and B channels.',
    pins: [
      ['R / G / B', 'Color channel anodes (each needs a 220Ω resistor)'],
      ['COM', 'Shared Cathode → GND (or V+ for Common Anode)']
    ],
    mistake: 'Putting one resistor on COM instead of 3 separate resistors (causes Red Vf ~2V to starve Blue Vf ~3.2V).',
    snippet: `void setup() { pinMode(9, OUTPUT); pinMode(10, OUTPUT); pinMode(11, OUTPUT); }\nvoid loop() {\n  analogWrite(9, 255); analogWrite(10, 60); analogWrite(11, 200);\n  delay(200);\n}`
  },
  resistor: {
    title: 'Current-Limiting Resistor (Axial Carbon/Metal Film)',
    summary: 'Opposes electric current according to Ohm’s Law: V = I · R.',
    physics: 'Converts excess voltage into tiny amounts of heat, protecting LEDs (220Ω–330Ω) or establishing defined HIGH/LOW idle logic levels on inputs (10kΩ pull-up/pull-down).',
    pins: [
      ['1 / 2', 'Non-polarized terminals (either direction works)']
    ],
    mistake: 'Using 10kΩ instead of 220Ω for an LED makes it barely visible (~0.3mA).',
    snippet: `// Ohm's Law: I = (Vsupply - Vled) / R`
  },
  cap: {
    title: '1000µF 16V Electrolytic Decoupling Capacitor',
    summary: 'Local energy reservoir mounted across the servo V+ and GND rail to swallow sudden current spikes.',
    physics: 'Current equals C · dV/dt. When 4–12 servos start moving simultaneously, rail voltage tries to droop; the capacitor instantly supplies transient charge so the power rail stays flat.',
    pins: [
      ['POS (+)', 'Must connect to V+ / UBEC_VOUT'],
      ['NEG (- White Stripe)', 'Must connect to GND!']
    ],
    mistake: 'Reversing polarity (+) to GND and (-) to V+ causes overheating, venting, or explosion in real hardware!',
    snippet: `// Place across V+ and GND as close to PCA9685 / Servo rail as possible.`
  },
  power: {
    title: '2S 18650 Battery Pack + 8A UBEC Buck Regulator',
    summary: '7.4V nominal (8.4V full) Li-Ion dual cell pack stepped down cleanly via switching UBEC to 5.0V/6.0V.',
    physics: 'Switching buck converters rapidly chop high voltage into an inductor + capacitor filter achieving ~90% efficiency, unlike linear regulators (LDOs) which burn excess voltage as heat.',
    pins: [
      ['UBEC_VOUT', 'High-current 5.0V / 6.0V rail for Servos (avoid 7.4V for MG90S!)'],
      ['M360_5V', 'Dedicated regulated 5V rail for MCU VIN'],
      ['GND', 'Common 0V reference']
    ],
    mistake: 'Leaving UBEC jumper at 7.4V destroys 6V-rated micro servos.',
    snippet: `// Set UBEC jumper to 5.0V or 6.0V for safe MG90S operation.`
  },
  breadboard: {
    title: 'Half-Size Solderless Breadboard',
    summary: 'Reusable spring-clip prototyping grid with continuous power rails and linked terminal rows.',
    physics: 'Horizontally along the top/bottom +/- rails, every socket shares a metal bus bar. In the central area across the DIP notch, groups of 5 holes (e.g. A1–E1 and F1–J1) are shorted together vertically.',
    pins: [
      ['TP / TN / BP / BN', 'Continuous horizontal + / - power distribution rails'],
      ['A1–B10, F1–G10', 'Linked terminal strip columns across center divider']
    ],
    mistake: 'Bridging opposite sides of a chip across the same vertical strip shorts its pins together — straddle chips over the center trench.',
    snippet: `// Top/Bottom + and - rails run horizontally; A-B & F-G columns connect vertically.`
  },
  lcd1602: {
    title: 'LCD 16×2 Character Display (I2C Backpack)',
    summary: '2-row × 16-character HD44780 screen driven over 2 I2C wires using a PCF8574 I/O expander.',
    physics: 'Without the I2C backpack, an HD44780 requires 6–10 parallel GPIO pins; the PCF8574 serializes commands over SDA/SCL at address 0x27.',
    pins: [
      ['GND / VCC', '0V / 5V display power'],
      ['SDA / SCL', 'I2C Data / Clock (0x27)']
    ],
    mistake: 'Forgetting `lcd.backlight()` makes characters very faint.',
    snippet: `#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nvoid setup() {\n  lcd.init(); lcd.backlight();\n  lcd.setCursor(0, 0); lcd.print("Hello World!");\n}\nvoid loop() { delay(500); }`
  },
  ssd1306: {
    title: 'SSD1306 128×64 Monochrome OLED Display',
    summary: 'Self-emissive organic LED graphic pixel matrix controlled over I2C/SPI with crisp typography & shapes.',
    physics: 'Each pixel is an organic diode generating its own light (no backlight needed, infinite contrast). Screen buffer (1024 bytes) updates in RAM and pushes out on `display()`.',
    pins: [
      ['DATA / CLK', 'I2C SDA / SCL (or SPI MOSI / SCK)'],
      ['3V3 / VIN / GND', 'Power & Ground']
    ],
    mistake: 'Drawing shapes or text without calling `oled.display()` — changes remain invisible in the RAM framebuffer!',
    snippet: `#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 oled(128, 64, &Wire, -1);\nvoid setup() {\n  oled.begin();\n  oled.clearDisplay();\n  oled.setTextSize(1); oled.setTextColor(SSD1306_WHITE);\n  oled.setCursor(8, 12); oled.println("OLED READY");\n  oled.drawRect(8, 28, 64, 18, 1);\n  oled.display();\n}\nvoid loop() { delay(500); }`
  },
  led_ring: {
    title: 'WS2812B / NeoPixel 16-LED Ring',
    summary: '16 individually addressable 24-bit RGB LEDs controlled from a single MCU digital pin.',
    physics: 'Each LED embeds a WS2811 constant-current PWM IC that latches its 24 bits (G, R, B) and forwards the remaining bitstream out of `DOUT` to the next pixel at 800 kHz.',
    pins: [
      ['VCC / GND', '5V power & Common GND'],
      ['DIN / DOUT', 'Single-wire data in / daisy-chain out']
    ],
    mistake: 'Calling `setPixelColor()` without calling `strip.show()`.',
    snippet: `#include <Adafruit_NeoPixel.h>\nAdafruit_NeoPixel strip(16, 6, NEO_GRB + NEO_KHZ800);\nvoid setup() { strip.begin(); }\nvoid loop() {\n  static int i = 0;\n  strip.clear();\n  strip.setPixelColor(i % 16, 0, 220, 255);\n  strip.show();\n  i++; delay(100);\n}`
  },
  pot: {
    title: 'Rotary Potentiometer (Variable Voltage Divider)',
    summary: '3-terminal resistive track whose sliding wiper splits supply voltage from 0V to Vcc.',
    physics: 'Forms two resistors in series whose ratio changes smoothly with knob angle: Vout = Vin · (R2 / (R1 + R2)). Fed to an ADC pin via `analogRead()`.',
    pins: [
      ['VCC / GND', 'Top and bottom of the resistive track'],
      ['SIG', 'Wiper voltage connected to MCU ADC pin']
    ],
    mistake: 'Wiring `SIG` to a digital-only pin instead of an ADC-capable pin (`A0..A7` or `D34/D35`).',
    snippet: `void setup() { Serial.begin(115200); }\nvoid loop() {\n  Serial.println(analogRead(A0));\n  delay(150);\n}`
  },
  button: {
    title: 'Tactile Pushbutton (Normally Open)',
    summary: 'Momentary switch bridging pins 1.l/1.r to pins 2.l/2.r while pressed.',
    physics: 'With `INPUT_PULLUP`, an internal ~20k–50kΩ resistor holds the pin HIGH (`1`). Pressing connects it to GND (`0`), known as active-LOW logic — eliminating floating noise.',
    pins: [
      ['1.l / 1.r', 'Internally connected side A'],
      ['2.l / 2.r', 'Internally connected side B (connects to A when pressed)']
    ],
    mistake: 'Using plain `INPUT` without a pull-up or pull-down resistor leaves the input floating.',
    snippet: `void setup() {\n  Serial.begin(115200);\n  pinMode(4, INPUT_PULLUP);\n}\nvoid loop() {\n  if (digitalRead(4) == LOW) Serial.println("Pressed!");\n  delay(80);\n}`
  },
  servo_mg996r: {
    title: 'MG996R High-Torque Metal Gear Servo (11 kg·cm)',
    summary: 'Standard-size metal-gear hobby servo delivering 9.4–11 kg·cm stall torque — ideal for robot arms and heavy quadruped joints.',
    physics: 'Runs on 50 Hz PWM pulses (500–2500µs). Operating voltage is 4.8V–7.2V, drawing ~1.2A moving and up to 2.5A stall peak — requires a high-current UBEC or buck rail.',
    pins: [
      ['PWM (Orange)', '50 Hz servo pulse signal'],
      ['V+ (Red)', '4.8V–7.2V high-current external rail (2.5A stall)'],
      ['GND (Brown)', 'Common GND shared with MCU']
    ],
    mistake: 'Running MG996R from an Arduino 5V pin or breadboard jumper wires — the 2.5A stall surge melts thin wires and browns out the MCU.',
    snippet: `#include <Servo.h>\nServo arm;\nvoid setup() { arm.attach(9); }\nvoid loop() {\n  arm.write(30); delay(700);\n  arm.write(150); delay(700);\n}`
  },
  servo_ds3218: {
    title: 'DS3218 20kg Waterproof Digital Servo',
    summary: 'High-torque coreless/metal-gear digital servo (20–21.5 kg·cm @ 6.8V) used in medium quadruped robot dogs and heavy arms.',
    physics: 'Digital controller updates the motor H-bridge at ~300 Hz for fast holding torque, drawing 2.5A–3.2A per stalled leg on 5.0V–6.8V.',
    pins: [
      ['PWM', '50–330 Hz control signal'],
      ['V+', '5.0V–6.8V high-current power rail (never >7.4V)'],
      ['GND', 'Common star-ground return']
    ],
    mistake: 'Powering multiple DS3218 joints from a 3A regulator — four stalled legs can pull >10A combined.',
    snippet: `#include <Adafruit_PWMServoDriver.h>\nAdafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);\nvoid setup() { pwm.begin(); pwm.setPWMFreq(50); }\nvoid loop() { pwm.setPWM(0, 0, 320); delay(500); }`
  },
  servo_sg90: {
    title: 'SG90 9g Micro Nylon-Gear Servo',
    summary: 'Ultra-light 9-gram micro servo (1.8 kg·cm) for panning ultrasonics, lightweight grippers, and small linkages.',
    physics: 'Internal nylon gears strip easily if hard-stopped past mechanical limits (check 544–2400µs pulse endpoints). Max 6.0V.',
    pins: [
      ['PWM', '50 Hz servo control signal'],
      ['V+', '4.8V–6.0V power rail'],
      ['GND', 'Common GND']
    ],
    mistake: 'Commanding 0° or 180° against a rigid mechanical stop until the nylon teeth shear.',
    snippet: `#include <Servo.h>\nServo pan;\nvoid setup() { pan.attach(9); }\nvoid loop() { pan.write(90); delay(500); }`
  },
  servo_360: {
    title: 'FS90R 360° Continuous-Rotation Servo',
    summary: 'Modified servo whose PWM pulse width controls speed and spin direction instead of a fixed angle.',
    physics: 'No angle feedback potentiometer reaches 360°: 90° (~1500µs) stops the shaft, 0° spins full speed Reverse, 180° spins full speed Forward.',
    pins: [
      ['PWM', '1500µs = Stop, <1500µs CCW, >1500µs CW'],
      ['V+', '4.8V–6.0V rail'],
      ['GND', 'Common GND']
    ],
    mistake: 'Expecting `write(90)` to point to a compass angle — it controls RPM and direction.',
    snippet: `#include <Servo.h>\nServo wheel;\nvoid setup() { wheel.attach(9); }\nvoid loop() {\n  wheel.write(180); delay(1000);\n  wheel.write(90); delay(500);\n}`
  },
  dc_motor: {
    title: 'DC Geared Motor (TT / 12V Brushed)',
    summary: 'Brushed DC motor coupled to a plastic/metal gearbox for wheeled robots, tank drives, and conveyors.',
    physics: 'Speed scales roughly linearly with average voltage (`analogWrite` PWM), while direction reverses polarity via an H-bridge (L298N / TB6612). Inductive back-EMF spikes occur when switched off.',
    pins: [
      ['M+', 'Motor Positive terminal (to Driver OUT1/AO1)'],
      ['M-', 'Motor Negative terminal (to Driver OUT2/AO2)']
    ],
    mistake: 'Connecting a DC motor directly to MCU GPIO pins — GPIO outputs max out at 20–40mA whereas motors pull 300–1500mA.',
    snippet: `// Driven via L298N / TB6612 H-bridge\ndigitalWrite(IN1, HIGH);\ndigitalWrite(IN2, LOW);\nanalogWrite(ENA, 200); // ~78% duty speed`
  },
  l298n: {
    title: 'L298N Dual H-Bridge Motor Driver',
    summary: 'Classic rugged dual-channel H-bridge module capable of driving two DC motors or one bipolar stepper up to 2A/channel.',
    physics: 'Uses bipolar Darlington transistors inside, which cause ~1.4V–2.0V internal voltage drop as heat (that is why it carries a big aluminum heatsink).',
    pins: [
      ['12V / GND', 'Motor battery supply (7V–24V) & common GND'],
      ['5V', 'Onboard 5V regulator output/logic supply'],
      ['ENA / ENB', 'PWM speed control inputs (remove jumper)'],
      ['IN1–IN4', 'Direction logic pairs (HIGH/LOW = Forward, LOW/HIGH = Reverse)'],
      ['OUT1–OUT4', 'Dual motor power outputs']
    ],
    mistake: 'Supplying only 6V to the 12V terminal — after the 2V BJT drop, motors only see ~4V.',
    snippet: `pinMode(5, OUTPUT); pinMode(6, OUTPUT); pinMode(7, OUTPUT);\ndigitalWrite(6, HIGH); digitalWrite(7, LOW);\nanalogWrite(5, 190);`
  },
  tb6612: {
    title: 'TB6612FNG Dual MOSFET Motor Driver',
    summary: 'Modern, cool-running MOSFET dual H-bridge (~1.2A continuous / 3.2A peak per channel) that wastes very little battery voltage.',
    physics: 'Low-Rds(on) MOSFETs drop <0.5V instead of L298N’s 2V drop, making it ideal for 2S Li-Ion/LiPo mobile robots.',
    pins: [
      ['VM / VCC / GND', 'Motor rail (4.5–13.5V), Logic (3.3/5V), Common GND'],
      ['STBY', 'Must be driven HIGH (or tied to VCC) to enable outputs'],
      ['PWMA / AIN1 / AIN2', 'Channel A speed & direction control'],
      ['AO1–AO2 / BO1–BO2', 'Motor A and B outputs']
    ],
    mistake: 'Leaving `STBY` floating LOW — both motor channels stay completely disabled.',
    snippet: `digitalWrite(STBY, HIGH);\ndigitalWrite(AIN1, HIGH); digitalWrite(AIN2, LOW);\nanalogWrite(PWMA, 200);`
  },
  a4988: {
    title: 'A4988 Stepper Motor Driver Carrier',
    summary: 'Microstepping bipolar stepper driver requiring just two MCU pins (`STEP` and `DIR`) to step accurately.',
    physics: 'Chops coil current via PWM to hold rated current safely even when driving a 3V–4V NEMA17 from 12V–24V `VMOT`.',
    pins: [
      ['VMOT / GND_M', 'High-voltage motor supply (8V–35V + 100µF cap!)'],
      ['VDD / GND', 'Logic 3.3V–5V supply'],
      ['STEP / DIR', 'Rising pulse steps motor; HIGH/LOW picks direction'],
      ['1A/1B, 2A/2B', 'Bipolar coil phase pairs']
    ],
    mistake: 'Unplugging the stepper motor wires while VMOT is powered — instant inductive kickback destroys the A4988.',
    snippet: `digitalWrite(DIR_PIN, HIGH);\nfor (int i = 0; i < 200; i++) {\n  digitalWrite(STEP_PIN, HIGH); delayMicroseconds(800);\n  digitalWrite(STEP_PIN, LOW); delayMicroseconds(800);\n}`
  },
  lipo_3s: {
    title: '3S LiPo Battery Pack (11.1V Nominal / 12.6V Full)',
    summary: '3-cell Lithium Polymer pack with high C-rating capable of 30A–60A burst current for heavy robots.',
    physics: 'Never discharge below 3.3V/cell (9.9V total) or overcharge above 4.2V/cell (12.6V). Always fuse/buck down before powering 5V logic or servos.',
    pins: [
      ['V+ (Red XT60)', '11.1V–12.6V unregulated main pack positive'],
      ['GND (Black XT60)', 'Pack negative / system star ground']
    ],
    mistake: 'Connecting 11.1V directly to an ESP32 `VIN` or 6V servos instead of using an LM2596 buck converter or UBEC.',
    snippet: `// Monitor divider or INA219: warn if Vbat < 10.5V (3.5V/cell)`
  },
  buck_lm2596: {
    title: 'LM2596 DC-DC Step-Down Buck Converter (3A)',
    summary: 'High-efficiency switching voltage regulator (~85–92%) converting 7V–35V battery input cleanly to 5.0V or 6.0V.',
    physics: 'Unlike a hot linear regulator (`7805` / `AMS1117`), a buck converter pulses an inductor (`33µH`) and catches flyback current so efficiency stays high.',
    pins: [
      ['IN+ / IN-', 'Raw battery input (e.g. 2S/3S LiPo)'],
      ['OUT+ / OUT-', 'Regulated output — verify voltage with multimeter BEFORE plugging load']
    ],
    mistake: 'Wiring `IN` and `OUT` backwards or forgetting to turn the brass trimpot down to 5.0V before connecting electronics.',
    snippet: `// Always probe OUT+ vs OUT- with a multimeter before connecting servos/MCU!`
  },
  mosfet_n: {
    title: 'IRLZ44N Logic-Level N-Channel MOSFET',
    summary: 'Solid-state low-side switch letting a 3.3V/5V GPIO pin switch high-current DC loads (solenoids, strips, pumps, motors).',
    physics: 'Voltage-controlled gate draws virtually zero steady DC current (`10kΩ` pull-down holds Gate OFF at boot). Rds(on) is ~22 mΩ, staying cool at high amps.',
    pins: [
      ['G (Gate)', 'MCU PWM pin (+ 220Ω series / 10kΩ pull-down to GND)'],
      ['D (Drain)', 'Negative side of Load (Load + goes to V_bat)'],
      ['S (Source)', 'System Common GND']
    ],
    mistake: 'Switching an inductive load (DC motor/relay) without a 1N4007 flyback diode across the motor.',
    snippet: `pinMode(9, OUTPUT);\nanalogWrite(9, 180); // PWM motor/heater low-side switch`
  },
  diode_1n4007: {
    title: '1N4007 Rectifier & Flyback Protection Diode',
    summary: '1A, 1000V one-way current valve essential across relays/motors (flyback) and series power rails (reverse-polarity guard).',
    physics: 'Conducts forward current (`~0.7V` drop) from Anode (`A`) to Cathode (`K`, silver stripe) and blocks reverse current.',
    pins: [
      ['A (Anode)', 'Connected to switched low side / negative coil leg'],
      ['K (Cathode Stripe)', 'Connected to positive supply rail (`V+`) in flyback mode']
    ],
    mistake: 'Connecting Cathode (`K`) directly to GND across V+ — creates a dead short when powered.',
    snippet: `// Passive safety part: band (K) always points toward higher voltage (+V) in flyback clamping`
  },
  bno055: {
    title: 'BNO055 9-DOF Absolute Orientation IMU (I2C)',
    summary: 'Smart Bosch 9-axis sensor (gyro + accel + magnetometer) with an onboard Cortex-M0 doing sensor fusion for drift-free Quaternions/Euler angles.',
    physics: 'Eliminates manual complementary/Kalman tuning by outputting fused Heading, Roll, and Pitch at 100 Hz over I2C (`0x28` or `0x29`).',
    pins: [
      ['VIN / GND', '3.3V or 5V power & Common GND'],
      ['SDA / SCL', 'Hardware I2C Data & Clock bus']
    ],
    mistake: 'Forgetting to calibrate magnetometer near steel/motors for absolute yaw.',
    snippet: `#include <Wire.h>\n#include <Adafruit_BNO055.h>\nAdafruit_BNO055 bno(55, 0x28);\nvoid setup() { Wire.begin(); bno.begin(); }`
  },
  vl53l0x: {
    title: 'VL53L0X Time-of-Flight (ToF) Laser Ranging Sensor',
    summary: 'Millimeter-accurate 940nm eye-safe IR laser distance sensor (30mm to 2000mm) over I2C (`0x29`).',
    physics: 'Measures single-photon travel time, avoiding the wide cone reflections and soft-cloth absorption issues of ultrasonic sensors.',
    pins: [
      ['VIN / GND', '3.3V–5V power & Common GND'],
      ['SCL / SDA', 'Hardware I2C Clock & Data bus']
    ],
    mistake: 'Putting two VL53L0X sensors on one I2C bus without toggling `XSHUT` to assign unique addresses.',
    snippet: `#include <Wire.h>\n// Default VL53L0X I2C address: 0x29\nvoid setup() { Wire.begin(); Serial.begin(115200); }`
  },
  ina219: {
    title: 'INA219 High-Side I2C Current & Power Monitor',
    summary: 'Measures bus voltage (up to 26V), load current (up to ±3.2A via 0.1Ω R100 shunt), and watts in real time over I2C (`0x40`).',
    physics: 'Computes `I = V_shunt / 0.1Ω` across `VIN+` and `VIN-` in series with the positive battery feed.',
    pins: [
      ['VIN+ / VIN-', 'Series in positive rail: Battery+ -> VIN+, VIN- -> Load+'],
      ['VCC / GND', '3.3V–5V logic power & Common GND'],
      ['SCL / SDA', 'I2C bus (note: set PCA9685 to 0x41 if sharing I2C!)']
    ],
    mistake: 'Wiring `VIN+` to V+ and `VIN-` to GND instead of in series — shorts out the 0.1Ω shunt resistor!',
    snippet: `#include <Wire.h>\n// Watch I2C address conflict: INA219 default 0x40 matches PCA9685!`
  },
  hc05: {
    title: 'HC-05 Bluetooth Classic UART Module',
    summary: 'Wireless SPP serial link letting phones or PCs send live drive/telemetry commands at 9600–115200 baud.',
    physics: 'Cross-connects UART TX/RX: Module `TXD` goes to MCU `RX`, and Module `RXD` (3.3V logic!) receives MCU `TX`.',
    pins: [
      ['VCC / GND', '5V power & Common GND'],
      ['TXD / RXD', 'UART TX (to MCU RX) and 3.3V RX (from MCU TX)']
    ],
    mistake: 'Connecting `TXD -> TX` and `RXD -> RX` instead of crossing TX ↔ RX, or leaving it plugged into Nano/Uno D0/D1 during USB upload.',
    snippet: `void setup() { Serial.begin(9600); }\nvoid loop() {\n  if (Serial.available()) { char cmd = Serial.read(); }\n}`
  }
};

export const FAULT_COACH_GUIDES = {
  overvoltage: {
    title: 'Why Did Over-Voltage Smoke Occur?',
    explanation: 'You applied 7.4V directly to servos rated for 4.8V–6.0V max. Exceeding gate/regulator breakdown voltage permanently shorts the internal H-bridge driver IC inside micro servos.',
    check: 'Select the 📟 Meter tool and probe UBEC_VOUT vs GND — you will read 7.40V.',
    fix: 'Switch UBEC voltage back to 5.0V or 6.0V (or click Auto-Fix Parts).'
  },
  cap_polarity: {
    title: 'Why Did Reverse Capacitor Polarity Fault?',
    explanation: 'Electrolytic capacitors rely on a microscopic aluminum-oxide insulating layer formed strictly in one polarity. Reverse voltage dissolves that oxide film, turning the capacitor into a dead short across your battery!',
    check: 'Check the white stripe (-) on the 1000µF capacitor: POS (+) must go to UBEC_VOUT and NEG (-) to GND.',
    fix: 'Delete the swapped wires and re-wire POS → V+ and NEG → GND.'
  },
  brownout: {
    title: 'Why Did an MCU Brownout Reset Happen?',
    explanation: 'Servos draw 500–800mA each when accelerating against load. A microcontroller’s onboard 3.3V/5V regulator cannot supply that current, causing rail voltage to collapse and rebooting the CPU.',
    check: 'Use the 📟 Meter to check where servo V+ is wired — it shares a net with MCU 3V3 or VIN!',
    fix: 'Route Servo V+ strictly to UBEC_VOUT / PCA9685 V+, sharing only Common GND.'
  },
  i2c_swapped: {
    title: 'Why Did I2C Communication Fail?',
    explanation: 'I2C requires SDA (Data) to match SDA and SCL (Clock) to match SCL on every device on the bus. Swapping them prevents ACK bits from arriving.',
    check: 'Trace yellow (SDA) and green (SCL) wires from your MCU I2C pins (ESP32 D21/D22, Nano/Uno A4/A5, Mega SDA/SCL).',
    fix: 'Reconnect MCU SDA → Peripheral SDA and MCU SCL → Peripheral SCL (or click ⚡ Auto-Wire).'
  }
};

export function explainArduinoSketch(code) {
  const src = String(code || '');
  const items = [];
  const add = (token, category, text) => items.push({ token, category, text });

  if (/Adafruit_PWMServoDriver/.test(src)) {
    add('Adafruit_PWMServoDriver', 'I2C Driver', 'Initializes the PCA9685 PWM chip at address 0x40 and sets 50 Hz (20 ms period) for standard hobby servos.');
  }
  if (/LiquidCrystal_I2C/.test(src)) {
    add('LiquidCrystal_I2C', 'Display', 'Drives a 16×2 or 20×4 character LCD over just 2 I2C wires (SDA & SCL) instead of 6–10 digital pins.');
  }
  if (/Adafruit_SSD1306/.test(src)) {
    add('Adafruit_SSD1306', 'Display', 'Buffers text & graphics in RAM and pushes 128×64 pixels onto the OLED screen when display() is called.');
  }
  if (/Adafruit_NeoPixel/.test(src)) {
    add('Adafruit_NeoPixel', 'Addressable LED', 'Streams 24-bit GRB color data on one pin; show() latches colors onto NeoPixel chips.');
  }
  if (/Stepper\b/.test(src)) {
    add('Stepper', 'Motion', 'Energizes motor coils sequentially; step(N) advances the shaft by N × 1.8°.');
  }
  if (/MPU6050/.test(src)) {
    add('MPU6050', 'Sensor', 'Reads 3-axis accelerometer + gyroscope data over I2C (0x68) for robot balance feedback.');
  }
  if (/DHT\b/.test(src)) {
    add('DHT', 'Sensor', 'Queries calibrated ambient temperature (°C) and relative humidity (%) via single-wire digital timing.');
  }
  if (/Serial\.begin/.test(src)) {
    add('Serial.begin(115200)', 'Telemetry', 'Opens UART serial link at 115,200 bits/sec so Serial.print() streams telemetry and numeric curves to the Plotter.');
  }
  if (/pinMode\s*\([^)]*INPUT_PULLUP/.test(src)) {
    add('INPUT_PULLUP', 'Digital I/O', 'Activates the MCU internal ~45kΩ pull-up resistor so idle buttons read HIGH (1) and pressed buttons read LOW (0).');
  } else if (/pinMode\s*\(/.test(src)) {
    add('pinMode(pin, OUTPUT/INPUT)', 'Digital I/O', 'Configures MOSFET pin drivers either as high-impedance voltage sensors (INPUT) or push-pull output drivers (OUTPUT).');
  }
  if (/pulseIn\s*\(/.test(src)) {
    add('pulseIn(ECHO, HIGH)', 'Timing', 'Measures echo pulse width in microseconds; dividing by 58 converts sound round-trip time to centimeters.');
  }
  if (/analogRead\s*\(/.test(src)) {
    add('analogRead(pin)', 'ADC', 'Samples continuous voltage via internal SAR ADC into an integer (0–1023 on AVR 10-bit, 0–4095 on ESP32 12-bit).');
  }
  if (/analogWrite\s*\(/.test(src)) {
    add('analogWrite(pin, 0..255)', 'PWM', 'Toggles the output HIGH/LOW rapidly at a duty cycle (val/255) to smoothly dim LEDs or vary motor power.');
  }
  if (/digitalWrite\s*\(/.test(src)) {
    add('digitalWrite(pin, HIGH/LOW)', 'Digital I/O', 'Drives a GPIO pin to logic rail voltage (HIGH) or 0V Ground (LOW), captured live by the Logic Analyzer.');
  }
  if (/delay(Microseconds)?\s*\(/.test(src)) {
    add('delay() / loop()', 'Execution Flow', 'setup() runs once on power-up, then loop() repeats endlessly while pauses yield timing between steps.');
  }

  if (!items.length) {
    add('setup() & loop()', 'Lifecycle', 'Put one-time configuration in setup() and repeating hardware control inside loop().');
  }
  return items;
}
