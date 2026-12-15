// The stable array index is stored in design files. Display order is independent.
// Retired demonstrations remain readable when opening an old design.
export const mechanics = [
  ["Ramp run", "How does ramp angle affect speed at impact?", "Ramp"],
  ["Kinetic friction", "How does friction change stopping distance?", "Mat"],
  ["1D collisions", "How much momentum transfers between carts?", "Cart"],
  ["Newton’s second law", "How does mass affect acceleration at a fixed force?", "Mass"],
  ["Blank table", "Choose equipment and build your own experiment.", ""],
  ["Domino wave", "How does the spacing affect the wave?", "Domino"],
  ["Bounce test", "How does restitution affect rebound height?", "Ball"],
  ["Spring oscillations", "How does stiffness affect the period of a spring?", "Spring"],
  ["Simple pendulum", "Where in its swing is the pendulum fastest?", "Rod"],
  ["Seesaw", "How does the load position affect rotation?", "Beam"],
  ["Conveyor line", "How fast is the crate when it crosses the gate?", "Conveyor"],
  ["Rolling motion", "Which reaches the bottom first, the wheel or the ball?", "Wheel"],
  ["Chain reaction", "How does ramp angle affect speed at the photogate?", "Gate"],
  ["Free fall", "Does mass change the time it takes to fall?", "Ball"],
  ["Projectile motion", "Does horizontal speed change the time in the air?", "Gate"],
  ["Energy on a ramp", "How does release height affect the cart’s speed?", "Ramp"],
  ["Torque balance", "Where must each load sit to balance the beam?", "Beam"],
  ["Impulse and momentum", "How does time under force change momentum?", "Cart"],
  ["2D collisions", "How is momentum shared along each axis?", "Puck"]
];
export const mechanicsOrder = [13, 14, 3, 1, 15, 17, 2, 18, 16, 11, 7, 8];

export const circuits = [
  ["Ohm’s law", "How does voltage affect current at a fixed resistance?", "Resistor"],
  ["Series circuits", "How is voltage shared by two resistors in series?", "Voltmeter"],
  ["Parallel circuits", "How do the branch currents compare with the total?", "Ammeter"],
  ["Electric power", "How does the rheostat change the lamp’s power?", "Lamp"],
  ["Blank circuit", "Add a battery and a load, then connect the terminals.", ""],
  ["RC charging", "How long does the capacitor take to reach 63% of the supply voltage?", "Capacitor"],
  ["RL circuit", "How does inductance change the rate at which current rises?", "Inductor"],
  ["LED circuit", "How does a series resistor limit the current through an LED?", "LED"],
  ["Temperature sensor", "How does temperature affect the voltage across an NTC thermistor?", "Thermistor"],
  ["Light sensor", "How does illuminance change the output of a voltage divider?", "LDR"],
  ["Fuse protection", "What current opens the fuse and stops the flow?", "Fuse"]
];
export const circuitsOrder = [0, 3, 1, 2, 5, 6, 7, 8, 9, 10];

export function environment(lesson){
  return {gravity:9.81,gravityX:0,gravityZ:0,friction:[2,3,17,18].includes(lesson)?0:.18,bounce:.35,rails:false};
}
