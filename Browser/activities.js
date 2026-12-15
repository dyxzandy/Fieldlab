import {mechanics,circuits} from './lessons.js';

// Each investigation is tied to a saved setup ID, independent of picker order.
const motion={
  13:['Drop both balls from the same height. Keep gravity at 9.81 m/s².', 'Pause just after landing and compare Position Y for the two balls. Find the first minimum of each curve.', 'Both drops start 0.55 m above the platform. The ideal fall time √(2h/g) is about 0.335 s.'],
  14:['One ball drops from rest. Give the other a horizontal speed of 2 m/s.', 'Compare Position Y for both balls. Reset and increase the horizontal speed to 3 m/s.', 'Horizontal speed changes the range. Both balls have the same vertical acceleration.'],
  3:['The two carts feel the same 0.80 N force. One cart carries an extra 0.50 kg.', 'Run for about one second. Pause, expand the Speed graph and compare the two carts.', 'The slope gives acceleration. Doubling total mass halves the slope when the net force is fixed.'],
  1:['Leave the two blocks at the same starting speed. Check the friction of each mat.', 'Run until the blocks stop, then compare Distance for both blocks.', 'The ideal stopping distance is v²/(2μg). Quadrupling friction should reduce the distance to one quarter.'],
  15:['Start with the cart high on the ramp. Use the ruler in Front view to compare heights.', 'Run until the photogate registers. Note its speed. Reset and move the cart lower on the same ramp.', 'Compare mgh with ½mv². Account for energy lost to friction between release and the gate.'],
  17:['Check the cart’s mass and applied force. Leave the table friction at zero.', 'Run past both gates. Record each crossing time and gate speed.', 'Compare FΔt with mΔv. Both should be close to 0.40 N·s for the default setup.'],
  2:['Keep the friction at zero and run the two carts into one another.', 'Pause and compare Momentum X just before and after contact. Add the two signed values at each time.', 'With negligible external impulse, total momentum stays constant. Try a different restitution and compare kinetic energy.'],
  18:['Use Top view and run the off-center puck collision.', 'Compare Momentum Z for both pucks. Repeat for Momentum X before and after the collision.', 'The sideways momenta should cancel. Compare the sum along the original direction of travel separately.'],
  16:['Check each mass and measure its distance from the pivot with the ruler.', 'Run, reset, then move the heavier block 3 cm farther from the pivot. Watch the direction of rotation.', 'For balance, opposing torques mgr are equal. The beam starts with a 0.20 kg load at 18 cm and a 0.40 kg load at 9 cm.'],
  11:['Check that both lanes have matching ramps and gates.', 'Run until the wheel and ball pass their gates. Compare crossing times and speeds.', 'Compare speed with radius times angular speed. A difference can indicate slipping.'],
  7:['Select the spring and note its stiffness. Keep the mass and damping fixed.', 'Run for several cycles. Pin Position X in the expanded graph, reset and double the stiffness. Compare the peak spacing.', 'For weak damping, T ≈ 2π√(m/k). Doubling stiffness should shorten the period by a factor of √2.'],
  8:['Switch to Front view. Check the length of the rod and the release height.', 'Run for several swings. Pause and compare the timing of the Speed peaks with the low points of Position Y.', 'At the bottom, gravitational potential energy is lowest. A speed maximum should occur near that point.']
};
const electric={
  5:['Keep the supply at 6 V, resistance at 1000 Ω and capacitance at 1000 µF.', 'Open Time graph. Inspect the voltage at 1 s, then try Discharge. Double the resistor or capacitance and repeat.', 'The time constant is RC. After one time constant the voltage has reached 63.2% of its final value on charging, or fallen to 36.8% on discharge.'],
  6:['Use a 1000 mH inductor and a 10 Ω resistor.', 'Open Time graph and choose current. Find the time to reach 63% of the final reading.', 'The time constant is L/R, or 0.10 s. Doubling the inductance doubles the rise time.'],
  7:['Set the resistor to 330 Ω. Change the battery from 1 to 6 V.', 'Use Sweep to graph LED current against supply voltage. Try a second resistance.', 'Above 2 V the model conducts. At 6 V it draws about 11.8 mA with 330 Ω in series.'],
  8:['Begin with the thermistor at 25 °C.', 'Sweep its temperature and read the voltage across it. Compare with the room temperature reading.', 'The thermistor resistance falls as temperature rises. At 25 °C the two resistances are equal, so the voltage divides equally.'],
  9:['Set the light sensor to 100 lx.', 'Increase illuminance and record the resistance and voltage of the LDR.', 'A brighter light lowers resistance, so the sensor takes a smaller fraction of the supply voltage.'],
  10:['Keep the resistance at 50 Ω. Set the fuse rating to 200 mA.', 'Lower the rating until the circuit opens. Raise the rating to reset the model.', 'At 6 V the current is 120 mA. The ideal fuse trips below this rating.'],
  0:['Keep the switch closed and the resistor at 100 Ω.', 'Choose Sweep under Meter readings. Vary the supply from 1 to 12 V and plot the resistor current.', 'I = V/R. At 6 V, expect 0.060 A. The slope of current against voltage is 1/R.'],
  3:['Keep the battery at 6 V and the lamp at 60 Ω.', 'In Sweep, vary the rheostat from 10 to 150 Ω. Choose the lamp and plot its power.', 'Calculate P = VI for one point. The ideal lamp has constant resistance, so reducing its current dims it.'],
  1:['Use Diagram to locate both resistors and the ammeter.', 'Check the voltage across each resistor by selecting it. Compare their sum with the battery voltage.', 'Two series resistors carry the same current. At 6 V, the 100 Ω and 200 Ω resistors drop 2 V and 4 V.'],
  2:['Use Diagram to find the two branches. Leave the switch closed.', 'Select each resistor and note the current. Compare the sum with the ammeter reading.', 'At 6 V, the two branches draw 0.060 A and 0.030 A. The current through the battery should be 0.090 A.']
};
export function openActivity({electric:isDC,id,icon,pic,dialog,close,guide,choose}){
  const [name,question,kind]=(isDC?circuits:mechanics)[id];
  const steps=(isDC?electric:motion)[id];
  if(!steps)return guide();
  dialog('Experiment guide','<div class="activityHero">'+pic(kind)+'<div><strong>'+name+'</strong><p>'+question+'</p></div></div>'+
    '<div class="activityStep"><b>1</b><div><strong>Set up</strong><p>'+steps[0]+'</p></div></div>'+
    '<div class="activityStep"><b>2</b><div><strong>Measure</strong><p>'+steps[1]+'</p></div></div>'+
    '<details><summary>Check your prediction</summary><p>'+steps[2]+'</p></details>'+
    '<div class="row"><button id="pickLab" class="soft">'+icon('FlaskConical')+'Experiments</button><button id="goLab" class="primary">Back to lab'+icon('ArrowRight')+'</button></div>','activityDialog');
  document.querySelector('#goLab').onclick=close;document.querySelector('#pickLab').onclick=choose
}
