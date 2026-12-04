// RC car build & learn: parts list, wiring, step-by-step assembly, lessons with knowledge checks,
// troubleshooting and the ESP32 firmware that runs the same autopilot as the simulator.
import { CAR_FIRMWARE } from './car-firmware.js';

const STORE_KEY = 'quadruped_lab_car_learn_v1';

export const CAR_PARTS = [
  { group: 'Drive', name: '1/12–1/10 4WD rolling chassis (≈26 cm wheelbase)', qty: 1, why: 'Frame, suspension, differentials, steering linkage and wheels. Buy one with a 370-size brushed motor fitted, or print a frame and buy the drivetrain parts.', note: 'Check that it takes a standard-size steering servo (40 × 20 mm).' },
  { group: 'Drive', name: '370 brushed motor with pinion', qty: 1, why: 'The motor the simulator models: about 1.6 Nm through the gearing and 15–18 km/h on 2S.', note: 'Often included with the chassis.' },
  { group: 'Drive', name: 'Brushed car ESC with reverse and BEC (e.g. 60 A, 2–3S)', qty: 1, why: 'Turns the ESP32\'s 1000–2000 µs pulse into motor power, with brake and reverse.', note: 'A drone ESC (20 A BLHeli type) is the wrong part: it drives brushless motors only and has no brake or reverse.' },
  { group: 'Drive', name: 'DS3218 steering servo (20 kg·cm, metal gears)', qty: 1, why: 'Moves the front wheels. Plenty of torque for a 1.3 kg car on grippy tyres.', note: 'Use a servo saver horn so a crash does not strip the gears.' },
  { group: 'Power', name: '2S LiPo 2200 mAh, 25C or better, XT60 plug', qty: 1, why: '7.4 V nominal, 8.4 V full. 2.2 Ah × 25C = 55 A, far above the ~15–20 A peaks the car draws.', note: '3S is faster but runs the motor and ESC hotter; start on 2S.' },
  { group: 'Power', name: 'LiPo balance charger + fireproof LiPo bag', qty: 1, why: 'LiPos must be balance-charged and charged somewhere a fire cannot spread.', note: 'Not optional.' },
  { group: 'Power', name: '6 V UBEC, 3 A or more', qty: 1, why: 'Powers the steering servo on its own rail. A stalled DS3218 pulls up to 2.5 A, more than most ESC BECs give.', note: 'You can share the one you bought for the dog while testing.' },
  { group: 'Power', name: '5 V buck converter (≥1 A, e.g. MP1584)', qty: 1, why: 'Feeds the ESP32 from the battery so motor and servo spikes cannot reset it.', note: 'Set it to 5.0 V with a multimeter before you connect the ESP32.' },
  { group: 'Power', name: 'Power switch (≥20 A) or XT60 loop key, XT60 pair, 14 AWG silicone wire', qty: 1, why: 'Main power path. Thin wire here means voltage sag and hot connectors.', note: '' },
  { group: 'Brain', name: 'ESP32 DevKit (WROOM-32)', qty: 1, why: 'Runs the firmware: Wi-Fi drive page, sensors and autopilot.', note: 'The Freenove WROVER camera board uses most of these pins for the camera. Keep it for an FPV add-on later.' },
  { group: 'Sensors', name: 'VL53L0X time-of-flight modules', qty: 3, why: 'Left, centre and right distance, 30–1200 mm reliable indoors, up to 2 m on good surfaces.', note: 'They all start at I2C address 0x29; the XSHUT pins let the firmware give each its own address.' },
  { group: 'Sensors', name: 'Resistors 100 kΩ + 33 kΩ', qty: 1, why: 'Voltage divider so the ESP32 can read battery voltage (8.4 V → 2.08 V on GPIO 34).', note: '' },
  { group: 'Sensors', name: 'INA219 module (optional)', qty: 1, why: 'Measures current on the 5 V or servo branch.', note: 'The stock 0.1 Ω shunt reads only up to 3.2 A: never put it in the motor path.' },
  { group: 'Build', name: 'M3 standoffs and screws, 3D-printed or plywood electronics plate, bumper mount', qty: 1, why: 'Holds the electronics above the chassis and the three ToF sensors on the front bumper.', note: '' },
  { group: 'Build', name: 'Dupont jumpers, heat-shrink, zip ties, 470 µF capacitor', qty: 1, why: 'Signal wiring, strain relief and a capacitor across the servo rail to absorb spikes.', note: '' }
];

export const CAR_PINS = [
  { from: 'ESC signal (white/yellow)', to: 'GPIO 25', note: '50 Hz, 1000–2000 µs, 1500 = neutral' },
  { from: 'ESC ground (black/brown)', to: 'GND', note: 'Leave the ESC\'s red BEC wire unconnected (tape it back)' },
  { from: 'Steering servo signal', to: 'GPIO 26', note: 'Servo + and − go to the 6 V UBEC rail' },
  { from: 'VL53L0X SDA (all three)', to: 'GPIO 21', note: 'One shared I2C bus' },
  { from: 'VL53L0X SCL (all three)', to: 'GPIO 22', note: '' },
  { from: 'VL53L0X VIN / GND', to: '3V3 / GND', note: 'The modules have their own regulator' },
  { from: 'XSHUT left / centre / right', to: 'GPIO 32 / 33 / 27', note: 'Firmware assigns 0x30 / 0x31 / 0x32' },
  { from: 'Battery divider midpoint', to: 'GPIO 34', note: '100 kΩ to battery +, 33 kΩ to GND' },
  { from: '5 V buck output', to: 'ESP32 VIN (5V) / GND', note: 'Unplug it when the USB cable is in' },
  { from: 'Status LED', to: 'GPIO 2', note: 'On-board LED on most DevKits' }
];

export const CAR_STEPS = [
  { id: 'bench', title: 'Bench-test the electronics first', body: 'Before anything goes on the chassis, flash the firmware onto the ESP32 on your desk with one VL53L0X wired up. Open the serial monitor at 115200 baud and wave your hand in front of the sensor: the distance should follow. Then add the other two sensors with their XSHUT wires and check that the boot log finds all three at 0x30, 0x31 and 0x32.', check: 'Serial log shows three sensors and changing distances.' },
  { id: 'chassis', title: 'Check the rolling chassis', body: 'With no electronics fitted, push the car along the floor and spin each wheel by hand. Everything should roll freely, the differentials should let the left and right wheels turn opposite ways, and no wheel should wobble. Set the gear mesh between pinion and spur gear with a strip of paper between them: tighten the motor screws, pull the paper out, and you have the right small gap.', check: 'Car rolls freely; gear mesh set with the paper trick.' },
  { id: 'servo', title: 'Centre and fit the steering servo', body: 'Power the servo from the UBEC and the ESP32 so it sits at 1500 µs (the firmware does this at boot), then press the servo-saver horn on as close to straight as the splines allow. Fit the servo and the steering link. Turn STEER_RANGE_US down to 250, power up and steer to each side: the wheels must stop before the linkage hits its end stops, or the servo will buzz, heat up and draw current all the time. Raise the range until full lock is just short of the stops (about 26° at the wheels, the same as the simulator). Fine-tune STEER_CENTER_US until the car runs straight.', check: 'Full lock both ways with no buzzing; car tracks straight.' },
  { id: 'esc', title: 'Mount the ESC and motor', body: 'Solder or plug the motor wires to the ESC. If the motor spins backwards later, swap the two motor wires. Stick the ESC down with double-sided tape where air reaches it and the wires do not touch the spur gear. Set the ESC to Forward/Brake/Reverse mode and 2S LiPo cut-off using its jumper or setup button (see its manual). Many car ESCs learn the throttle range: with the firmware sending 1500 µs at boot, follow the manual\'s calibration steps once.', check: 'ESC set to F/B/R and LiPo cut-off; throttle range calibrated.' },
  { id: 'power', title: 'Wire the power', body: 'Battery → XT60 → switch → ESC power input. From the same switched point take two branches: the 6 V UBEC for the servo rail and the 5 V buck for the ESP32. Use 14 AWG for the main path and short leads. Join all the grounds: battery −, ESC, UBEC, buck, ESP32 and servo. Put the 470 µF capacitor across the servo rail. Leave the ESC\'s red BEC wire unconnected so two regulators never fight on one rail.', check: 'Measured 6 V on the servo rail and 5 V on the ESP32 lead before connecting them.' },
  { id: 'sensors', title: 'Fit the ToF bumper', body: 'Mount the three VL53L0X boards about 5 cm above the ground on the front bumper: the centre one facing straight ahead, the side ones turned 30° outwards. These are the angles the simulator uses. Peel off the protective film over the lens, and keep anything (tape, a clear cover) away from the front of the sensor: it would see that instead of the room.', check: 'Sensors at 0° and ±30°, film removed, nothing in front of the lenses.' },
  { id: 'brain', title: 'Mount the ESP32 and wire the signals', body: 'Fix the ESP32 on the electronics plate with the antenna end clear of the battery, motor and any carbon fibre. Wire the signals as in the wiring table, and the battery divider to GPIO 34. Use zip ties for strain relief so a crash cannot pull a jumper off.', check: 'All signal wires match the pin table and are tied down.' },
  { id: 'first', title: 'First power-up with the wheels off the ground', body: 'Put the car on a box so the wheels spin freely. Switch on: the ESC should beep that it has seen neutral. Join the "rc-car" Wi-Fi from your phone and open 192.168.4.1. Drive gently forward and back, check the steering direction (STEER_REVERSED flips it) and that reverse works after the brake. Walk away from the car with your phone: when the page stops sending, the car must stop within half a second.', check: 'Forward, brake, reverse and steering correct; failsafe stops the wheels.' },
  { id: 'drive', title: 'Drive it, then let the autopilot drive', body: 'Drive on the floor with MAX_THROTTLE at 0.4 first, and raise it once you trust it. For the autopilot pick a big room with walls and boxes, tap "Autopilot", and stay ready to tap Stop. Watch the serial or page telemetry: if it turns too late, raise the urgency distance; if it backs out too often, lower the blocked distances. Try changes in the simulator first; the numbers are the same.', check: 'Autopilot drives a room for a minute without getting stuck.' },
  { id: 'battery', title: 'Battery care after every run', body: 'Stop when the firmware warns of low voltage (3.3 V per cell under load). Let the pack cool, balance-charge it at 1C (2.2 A) in the LiPo bag, and store it at about 3.8 V per cell if you will not drive for a few days. A pack that has puffed up is finished: stop using it and take it to a battery recycling point.', check: 'Pack charged in the bag, stored at storage voltage.' }
];

export const CAR_LESSONS = [
  {
    id: 'anatomy',
    title: 'How an RC car is put together',
    formula: 'Battery → ESC → motor → gears → differential → wheels',
    body: 'The motor spins fast with little torque, so a small pinion drives a large spur gear to trade speed for force. Differentials let the inside and outside wheels turn at different speeds through a corner; without them a wheel would have to skid. In 4WD a centre shaft sends drive to both axles, which helps on loose ground and on ramps. The front wheels turn on hinges (knuckles) pushed by a steering link from the servo, and the suspension keeps all four tyres on the ground over bumps, which is where grip comes from.',
    tip: 'The simulator models the same parts: spring and damper per corner, an open differential, and the steering servo\'s speed limit.',
    quiz: [
      { q: 'Why does a car need a differential?', opts: ['The inside and outside wheels travel different distances in a turn', 'To change gear ratio', 'To brake the motor'], ans: 0 },
      { q: 'A smaller pinion on the motor gives…', opts: ['More torque at the wheels and a lower top speed', 'More top speed and less torque', 'No change'], ans: 0 }
    ]
  },
  {
    id: 'motors',
    title: 'Motors and ESCs: brushed, brushless, and why a drone ESC will not do',
    formula: 'Torque falls in a straight line from stall to free speed; current follows torque',
    body: 'A brushed motor reverses when you swap its two wires, and its ESC is an H-bridge that can drive both ways and short the motor to brake. A brushless motor has three wires and needs an ESC that switches the phases in order. Car ESCs of both kinds add brake and reverse; most drone ESCs spin one way only and have no brake, because a propeller never needs them. Current is set by load, not by the battery: a stalled 370 motor can pull 20 A, so the ESC has a current limit and the wiring must be thick. The BEC is a regulator inside the ESC that gives 5–6 V for a servo and receiver.',
    tip: 'In the simulator, try the brushless motor on rough ground at full throttle: it has enough torque to flip the car.',
    quiz: [
      { q: 'Why is a 20 A drone ESC a poor choice for this car?', opts: ['It has no brake or reverse and drives brushless motors only', 'It is too small to fit', 'It needs 12 V'], ans: 0 },
      { q: 'When does a DC motor draw the most current?', opts: ['When it is stalled or just starting', 'At top speed with no load', 'When it is coasting'], ans: 0 }
    ]
  },
  {
    id: 'lipo',
    title: 'LiPo batteries: voltage, C rating and safety',
    formula: 'V_terminal = V_open − I × R_internal   ·   max current ≈ capacity × C',
    body: 'A LiPo cell is 4.2 V full, 3.7 V nominal and should never be run below about 3.3 V under load (3.0 V at rest is damage). A 2S pack is two cells in series: 8.4 V full. Every pack has internal resistance, so the voltage dips when the motor pulls hard; that dip is the sag you see on the simulator\'s plot. The C rating times the capacity gives the current it can supply: 2.2 Ah × 25C = 55 A. LiPos burn hot if punctured, over-charged or over-discharged, so charge them with a balance charger in a LiPo bag, never unattended, and store them at about 3.8 V per cell.',
    tip: 'The firmware reads the pack voltage through a divider and stops the car at 3.3 V per cell, as a good ESC cut-off does.',
    quiz: [
      { q: 'A 2S LiPo reads 6.4 V under load. What should you do?', opts: ['Stop and recharge: that is 3.2 V per cell', 'Keep going, it is fine above 6 V', 'Charge it at 5C to recover it'], ans: 0 },
      { q: 'Why does the battery voltage drop when you accelerate?', opts: ['Current through the internal resistance', 'The ESC turns the voltage down', 'The battery is empty'], ans: 0 }
    ]
  },
  {
    id: 'steering',
    title: 'Steering: servo, end points and trim',
    formula: '1500 µs = centre · ±400 µs ≈ full lock (set per car)',
    body: 'A hobby servo turns to a position set by the pulse width it receives 50 times a second. The steering linkage has physical end stops; if the servo is told to go past them it pushes against the stop, buzzes, heats up and draws stall current all the time. So the firmware limits the pulse range (end points) and lets you shift the centre (trim) so the car runs straight. A servo saver is a spring inside the horn that gives way in a crash instead of the servo gears. Steering speed matters too: a DS3218 takes about 0.15 s for 60°, which the simulator models as a rate limit.',
    tip: 'If the car wanders at speed, check for slop in the steering links before you blame the code.',
    quiz: [
      { q: 'The servo buzzes and gets hot at full lock. Why?', opts: ['The pulse range is past the linkage\'s end stop', 'The servo needs a higher voltage', 'The ESC is not calibrated'], ans: 0 },
      { q: 'What does a servo saver do?', opts: ['Gives way in a crash so the servo gears survive', 'Saves battery power', 'Stores the centre position'], ans: 0 }
    ]
  },
  {
    id: 'tof',
    title: 'Time-of-flight sensors and the shared I2C bus',
    formula: 'distance = speed of light × round-trip time / 2',
    body: 'A VL53L0X fires a pulse of invisible 940 nm laser light and times how long it takes to bounce back. Its cone is about 25° wide, it reads up to about 2 m on light-coloured walls and less on black or shiny objects, and bright sunlight blinds it. Every VL53L0X starts at I2C address 0x29, so three on one bus would talk over each other. The XSHUT pin keeps a sensor switched off: the firmware holds all three off, wakes one, gives it a new address, then wakes the next. Glass and mirrors may not reflect the pulse back at all, so the car treats "no reading" as "clear", which is a risk you should know about.',
    tip: 'Ultrasonic sensors (HC-SR04) are cheaper but slower and confused by soft surfaces and angles; ToF is better for a fast car.',
    quiz: [
      { q: 'Why does each VL53L0X need its own XSHUT wire?', opts: ['So the firmware can wake them one at a time and give each a new I2C address', 'To power the laser', 'To set the range'], ans: 0 },
      { q: 'Which obstacle is the hardest for a ToF sensor to see?', opts: ['A glass door', 'A white wall', 'A cardboard box'], ans: 0 }
    ]
  },
  {
    id: 'autopilot',
    title: 'The autopilot: a small state machine',
    formula: 'cruise → (blocked or stuck) → reverse 0.7 s → turn 0.6 s → cruise',
    body: 'Cruise steers toward whichever side has more room (left minus right distance) and adds a stronger turn and less throttle as the centre distance drops below 1 m. If the centre reads under 22 cm or a side under 12 cm, the car is blocked: it reverses for 0.7 s with the wheels turned the other way, which swings the nose toward the open side, then pulls away at full lock for 0.6 s before trusting the sensors again. Without a wheel encoder the real car detects "stuck" when it is driving but the centre distance has not changed for 0.8 s. The firmware uses exactly the numbers in the simulator, so you can tune there first.',
    tip: 'Change one number at a time and test it in the simulator\'s slalom and arena before flashing.',
    quiz: [
      { q: 'Why reverse with the wheels turned the opposite way?', opts: ['It swings the nose toward the open side', 'It reverses faster', 'It saves battery'], ans: 0 },
      { q: 'How does the real car know it is stuck without wheel sensors?', opts: ['Throttle is on but the centre distance has not changed', 'The ESC tells it', 'The battery voltage rises'], ans: 0 }
    ]
  },
  {
    id: 'failsafe',
    title: 'Failsafes: what happens when something goes wrong',
    formula: 'No command for 400 ms → throttle neutral',
    body: 'A runaway car is the most likely accident. The firmware stops the motor if the phone page stops sending commands for 400 ms, if the battery drops below the cut-off, or if the ESP32 restarts (it sends neutral at boot, so the ESC never sees a full-throttle pulse). Car ESCs also refuse to arm until they see neutral. Keep the first tests on a box with the wheels in the air, and always have a way to cut power: the switch or a loop key you can reach.',
    tip: 'Test the failsafe on purpose: walk out of Wi-Fi range with the wheels in the air and check that they stop.',
    quiz: [
      { q: 'Why does the firmware send 1500 µs to the ESC immediately at boot?', opts: ['The ESC arms only on neutral, and the car must not start moving on its own', 'To calibrate the servo', 'To charge the battery'], ans: 0 }
    ]
  }
];

export const CAR_TROUBLE = [
  { sym: 'ESC beeps over and over, motor does nothing', cause: 'It did not see neutral at power-on, or the throttle range was never learned', fix: 'Power the ESP32 first or together with the ESC; run the ESC\'s throttle calibration once' },
  { sym: 'Car brakes but will not reverse', cause: 'Car ESCs in F/B/R mode need neutral between brake and reverse', fix: 'The firmware does this double tap; check the ESC is not set to Forward/Brake only' },
  { sym: 'ESP32 resets when the motor starts', cause: 'Supply dip (brownout) from sharing the motor\'s supply or thin wires', fix: 'Feed the ESP32 from its own 5 V buck, join all grounds, use 14 AWG on the main path' },
  { sym: 'Steering twitches or buzzes', cause: 'Servo powered from 3.3 V or USB, a noisy ground, or end points past the stops', fix: 'Power it from the 6 V UBEC, add the 470 µF capacitor, reduce STEER_RANGE_US' },
  { sym: 'Only one ToF sensor found, at 0x29', cause: 'XSHUT wires missing or swapped', fix: 'Check GPIO 32/33/27 go to the three XSHUT pins; the boot log lists each address' },
  { sym: 'ToF reads "clear" right in front of an object', cause: 'Black, shiny or glass surface, sunlight, or the lens film still on', fix: 'Peel the film, test on a light wall, avoid sunlit rooms' },
  { sym: 'Car pulls to one side', cause: 'Steering trim or a bent link', fix: 'Adjust STEER_CENTER_US in steps of 10 µs' },
  { sym: 'Motor or ESC gets too hot to touch', cause: 'Gearing too tall, a binding drivetrain, or 3S on a 2S motor', fix: 'Fit a smaller pinion, check that wheels spin freely, go back to 2S' },
  { sym: 'Car stops and the LED blinks fast', cause: 'Battery under 3.3 V per cell', fix: 'Recharge the pack' },
  { sym: 'Phone page stops responding', cause: 'Out of range or the antenna blocked by the battery or carbon', fix: 'Move the ESP32 so its antenna end is clear; the failsafe stops the car meanwhile' },
  { sym: 'Battery is swollen', cause: 'Over-discharged, over-charged or damaged', fix: 'Stop using it, keep it in the LiPo bag and take it to battery recycling' }
];

function wiringSvg() {
  const box = (x, y, w, h, title, sub, color) => `
    <g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#0b1220" stroke="${color}" stroke-width="1.5"/>
    <text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700">${title}</text>
    <text x="${x + w / 2}" y="${y + 36}" text-anchor="middle" fill="#94a3b8" font-size="10">${sub}</text></g>`;
  const wire = (d, color, label, lx, ly) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.2"/>${label ? `<text x="${lx}" y="${ly}" fill="${color}" font-size="10" font-family="monospace">${label}</text>` : ''}`;
  return `<svg viewBox="0 0 760 470" class="w-full h-auto" role="img" aria-label="RC car wiring diagram">
    ${wire('M120 90 H200', '#f87171', '8.4 V', 140, 82)}
    ${wire('M270 90 H360', '#f87171', '', 0, 0)}
    ${wire('M235 110 V200 H300', '#f87171', '', 0, 0)}
    ${wire('M235 200 V300 H300', '#f87171', '', 0, 0)}
    ${wire('M480 90 H560', '#fbbf24', 'M+ / M−', 492, 82)}
    ${wire('M420 215 H560', '#f87171', '6 V servo rail', 440, 207)}
    ${wire('M420 315 H470', '#f87171', '5 V', 432, 307)}
    ${wire('M445 115 V140 H740 V320 H670', '#38bdf8', 'ESC signal → GPIO 25', 500, 133)}
    ${wire('M620 240 V270', '#38bdf8', '', 0, 0)}
    ${wire('M70 120 V360 H470', '#a78bfa', 'divider 100k/33k → GPIO 34', 80, 352)}
    ${wire('M520 380 V398 H185 M185 398 V410 M315 398 V410 M445 398 V410', '#34d399', 'I2C 3V3 · SDA 21 · SCL 22', 200, 392)}
    ${box(20, 60, 100, 60, '2S LiPo', '7.4 V · 2200 mAh', '#f87171')}
    ${box(200, 70, 70, 40, 'Switch', 'XT60', '#64748b')}
    ${box(360, 60, 120, 55, 'Car ESC', 'brushed · F/B/R', '#fbbf24')}
    ${box(560, 60, 120, 55, '370 motor', 'via gears + diffs', '#fbbf24')}
    ${box(300, 185, 120, 55, '6 V UBEC', '≥3 A', '#f87171')}
    ${box(560, 170, 140, 70, 'DS3218 servo', 'signal → GPIO 26', '#38bdf8')}
    ${box(300, 285, 120, 55, '5 V buck', 'MP1584', '#f87171')}
    ${box(470, 270, 200, 110, 'ESP32 DevKit', 'VIN 5 V · Wi-Fi AP rc-car', '#34d399')}
    <text x="570" y="330" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">ESC 25 · servo 26 · VBAT 34</text>
    <text x="570" y="346" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="monospace">XSHUT 32 · 33 · 27</text>
    ${box(130, 410, 110, 45, 'VL53L0X L', '0x30 · +30°', '#34d399')}
    ${box(260, 410, 110, 45, 'VL53L0X C', '0x31 · 0°', '#34d399')}
    ${box(390, 410, 110, 45, 'VL53L0X R', '0x32 · −30°', '#34d399')}
    <text x="20" y="38" fill="#64748b" font-size="10">All grounds joined. ESC red BEC wire left unconnected.</text>
  </svg>`;
}

function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
}
function saveStore(s) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: progress is just not kept */
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function mountCarLearn(hostEl) {
  const store = Object.assign({ steps: {}, quiz: {}, section: 'parts' }, loadStore());
  const SECTIONS = [
    ['parts', 'Parts'],
    ['wiring', 'Wiring'],
    ['assembly', 'Assembly'],
    ['lessons', 'Lessons'],
    ['firmware', 'Firmware'],
    ['trouble', 'Troubleshooting']
  ];
  const card = 'rounded-xl border border-lab-border bg-lab-inset';

  function partsHtml() {
    const groups = [...new Set(CAR_PARTS.map(p => p.group))];
    return `<p class="text-xs text-lab-muted mb-3">Everything for the car in the simulator: a 1.3 kg 4WD car on a 370 motor and 2S LiPo, steered by a DS3218, with three ToF sensors and an ESP32. Parts marked with a note are the ones people most often get wrong.</p>
      ${groups.map(g => `<h3 class="text-[11px] uppercase font-semibold text-amber-300 mt-4 mb-1.5">${esc(g)}</h3>
        <div class="space-y-1.5">${CAR_PARTS.filter(p => p.group === g).map(p => `
          <div class="${card} px-3 py-2">
            <div class="flex items-baseline justify-between gap-3"><span class="text-sm text-white font-semibold">${esc(p.name)}</span><span class="font-mono text-xs text-lab-muted shrink-0">× ${p.qty}</span></div>
            <div class="text-xs text-lab-muted mt-0.5">${esc(p.why)}</div>
            ${p.note ? `<div class="text-xs text-amber-200/90 mt-0.5">${esc(p.note)}</div>` : ''}
          </div>`).join('')}</div>`).join('')}`;
  }

  function wiringHtml() {
    return `<div class="${card} p-3">${wiringSvg()}</div>
      <table class="w-full mt-3 text-xs">
        <thead><tr class="text-left text-lab-muted"><th class="py-1 pr-2">From</th><th class="py-1 pr-2">To</th><th class="py-1">Note</th></tr></thead>
        <tbody>${CAR_PINS.map(p => `<tr class="border-t border-lab-border"><td class="py-1.5 pr-2 text-white">${esc(p.from)}</td><td class="py-1.5 pr-2 font-mono text-sky-300">${esc(p.to)}</td><td class="py-1.5 text-lab-muted">${esc(p.note)}</td></tr>`).join('')}</tbody>
      </table>
      <div class="${card} mt-3 px-3 py-2 text-xs text-lab-muted space-y-1">
        <div><span class="text-white font-semibold">Three power rails.</span> Motor power goes straight from the battery through the ESC. The servo gets its own 6 V UBEC, and the ESP32 its own 5 V buck, so a motor or servo current spike cannot reset the brain.</div>
        <div><span class="text-white font-semibold">One ground.</span> Every ground joins: battery −, ESC, UBEC, buck, ESP32, servo and sensors. Signals mean nothing without a shared ground.</div>
        <div><span class="text-white font-semibold">Before connecting the ESP32</span>, measure the buck output with a multimeter and set it to 5.0 V. Many come set to 12 V or more.</div>
      </div>`;
  }

  function assemblyHtml() {
    const done = CAR_STEPS.filter(s => store.steps[s.id]).length;
    return `<div class="flex items-center gap-3 mb-3">
        <div class="flex-1 h-2 rounded bg-lab-bg overflow-hidden"><div class="h-full bg-emerald-400" style="width:${Math.round(done / CAR_STEPS.length * 100)}%"></div></div>
        <span class="font-mono text-xs text-lab-muted">${done} / ${CAR_STEPS.length} done</span>
      </div>
      <ol class="space-y-2">${CAR_STEPS.map((s, i) => `
        <li class="${card} px-3 py-2.5 ${store.steps[s.id] ? 'opacity-70' : ''}">
          <div class="flex items-baseline gap-2"><span class="font-mono text-xs text-amber-300">${i + 1}.</span><span class="text-sm text-white font-semibold">${esc(s.title)}</span></div>
          <p class="text-xs text-lab-muted mt-1 leading-relaxed">${esc(s.body)}</p>
          <label class="mt-2 flex items-center gap-2 text-xs text-lab-fg cursor-pointer">
            <input type="checkbox" data-step="${s.id}" ${store.steps[s.id] ? 'checked' : ''}> <span>${esc(s.check)}</span>
          </label>
        </li>`).join('')}</ol>`;
  }

  function lessonsHtml() {
    return `<div class="space-y-3">${CAR_LESSONS.map(l => {
      const answers = store.quiz[l.id] || {};
      const right = l.quiz.filter((qq, qi) => answers[qi] === qq.ans).length;
      return `<article class="${card} px-3 py-3">
        <div class="flex items-baseline justify-between gap-3">
          <h3 class="text-sm text-white font-semibold">${esc(l.title)}</h3>
          <span class="font-mono text-[11px] ${right === l.quiz.length ? 'text-emerald-300' : 'text-lab-muted'} shrink-0">${right}/${l.quiz.length}</span>
        </div>
        <div class="mt-1 font-mono text-[11px] text-sky-300">${esc(l.formula)}</div>
        <p class="mt-2 text-xs text-lab-fg leading-relaxed">${esc(l.body)}</p>
        <p class="mt-2 text-xs text-amber-200/90">${esc(l.tip)}</p>
        <div class="mt-3 space-y-2">${l.quiz.map((qq, qi) => {
          const picked = answers[qi];
          return `<div><div class="text-xs text-white">${esc(qq.q)}</div>
            <div class="mt-1 flex flex-wrap gap-1.5">${qq.opts.map((o, oi) => {
              let cls = 'border-lab-border text-lab-muted hover:text-white';
              if (picked === oi) cls = oi === qq.ans ? 'border-emerald-400 text-emerald-300' : 'border-rose-400 text-rose-300';
              else if (picked !== undefined && oi === qq.ans) cls = 'border-emerald-400/50 text-emerald-300/80';
              return `<button type="button" data-quiz="${l.id}" data-q="${qi}" data-o="${oi}" class="px-2 py-1 rounded-md border bg-lab-bg text-[11px] ${cls}">${esc(o)}</button>`;
            }).join('')}</div></div>`;
        }).join('')}</div>
      </article>`;
    }).join('')}</div>`;
  }

  function firmwareHtml() {
    return `<p class="text-xs text-lab-muted mb-2">Arduino sketch for an ESP32 DevKit. It drives the ESC and steering servo, reads the three VL53L0X sensors, serves a drive page on its own Wi-Fi (join <span class="font-mono text-white">rc-car</span>, open <span class="font-mono text-white">192.168.4.1</span>) and runs the same autopilot as the simulator. Install the <span class="text-white">ESP32 board package</span> and the <span class="text-white">ESP32Servo</span> and <span class="text-white">Adafruit_VL53L0X</span> libraries, and change the Wi-Fi key before you flash it.</p>
      <div class="flex gap-2 mb-2">
        <button type="button" data-fw="copy" class="ui-btn px-3 py-1.5 text-xs">Copy sketch</button>
        <button type="button" data-fw="download" class="ui-btn px-3 py-1.5 text-xs">Download rc_car.ino</button>
        <span data-fw="msg" class="text-xs text-emerald-300 self-center"></span>
      </div>
      <pre class="${card} p-3 text-[11px] leading-snug font-mono text-lab-fg overflow-auto max-h-[60vh]">${esc(CAR_FIRMWARE)}</pre>`;
  }

  function troubleHtml() {
    return `<div class="space-y-1.5">${CAR_TROUBLE.map(t => `
      <div class="${card} px-3 py-2 grid gap-1 sm:grid-cols-3 text-xs">
        <div class="text-white font-semibold">${esc(t.sym)}</div>
        <div class="text-lab-muted">${esc(t.cause)}</div>
        <div class="text-emerald-200/90">${esc(t.fix)}</div>
      </div>`).join('')}</div>`;
  }

  const RENDER = { parts: partsHtml, wiring: wiringHtml, assembly: assemblyHtml, lessons: lessonsHtml, firmware: firmwareHtml, trouble: troubleHtml };

  function render() {
    const section = RENDER[store.section] ? store.section : 'parts';
    hostEl.innerHTML = `<div class="max-w-5xl mx-auto p-3">
      <div class="flex flex-wrap gap-1.5 mb-3">${SECTIONS.map(([id, label]) => `
        <button type="button" data-section="${id}" class="ui-btn px-3 py-1.5 text-xs ${id === section ? 'ui-btn-active' : ''}">${label}</button>`).join('')}</div>
      <div>${RENDER[section]()}</div>
    </div>`;
  }

  function onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.section) {
      store.section = t.dataset.section;
      saveStore(store);
      render();
      hostEl.scrollTop = 0;
    } else if (t.dataset.quiz) {
      const a = store.quiz[t.dataset.quiz] || (store.quiz[t.dataset.quiz] = {});
      a[Number(t.dataset.q)] = Number(t.dataset.o);
      saveStore(store);
      const y = hostEl.scrollTop;
      render();
      hostEl.scrollTop = y;
    } else if (t.dataset.fw === 'copy') {
      navigator.clipboard.writeText(CAR_FIRMWARE).then(
        () => { hostEl.querySelector('[data-fw="msg"]').textContent = 'Copied.'; },
        () => { hostEl.querySelector('[data-fw="msg"]').textContent = 'Copy failed: use Download.'; }
      );
    } else if (t.dataset.fw === 'download') {
      const url = URL.createObjectURL(new Blob([CAR_FIRMWARE], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rc_car.ino';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
  function onChange(e) {
    const id = e.target.dataset && e.target.dataset.step;
    if (!id) return;
    store.steps[id] = e.target.checked;
    saveStore(store);
    const y = hostEl.scrollTop;
    render();
    hostEl.scrollTop = y;
  }
  hostEl.addEventListener('click', onClick);
  hostEl.addEventListener('change', onChange);
  render();
  return {
    dispose() {
      hostEl.removeEventListener('click', onClick);
      hostEl.removeEventListener('change', onChange);
      hostEl.innerHTML = '';
    }
  };
}
