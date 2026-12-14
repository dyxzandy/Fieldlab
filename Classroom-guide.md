# Sixteen investigations

Work in pairs. One person sets up the apparatus and one records the prediction. Swap roles after each trial. Use the same model for every run in a comparison.

## 1 · Ramp run

**How does the angle affect speed at the bottom?**

Start with the cart at rest. Move the block away from the cart's path for the first comparison. Set the ramp to 10°, then 18°, then 26°. Keep the horizontal length, release point, cart mass and surface settings fixed. Record the peak speed each time.

For a frictionless point mass, a vertical drop of h gives v = √(2gh). How does changing the angle at a fixed horizontal release point change h? Explain any difference between the predicted and observed speeds. Put the block back and use quarter speed to identify the instant of impact on the graph.

## 2 · Friction race

**How far does each block travel before stopping?**

Both blocks start at 1.35 m/s. The mats have friction coefficients of 0.14 and 0.56. At 9.81 m/s², predict the stopping distance with d = v₀² / (2μg). Run until both stop. Pause, select each block in turn, and record its distance.

The ideal sliding predictions are about 0.66 m and 0.17 m. Why is one distance four times the other? Repeat after doubling one block's mass. Check that neither hits a stop or leaves its mat.

## 3 · Cart collision

**How does restitution affect a collision?**

Set table friction to zero. Keep both carts at 0.50 kg. Run twice, first with restitution 0.20 and then 0.80. Pause just before contact and step through it. Read each cart's speed before and after impact. Give rightward velocities positive signs and leftward velocities negative signs.

Compare total momentum, m₁v₁ + m₂v₂, before and after contact. Add each cart's kinetic energy separately. Which quantity changes more as you increase restitution? Keep rails off for a long run. Press 0 to bring both carts back into view.

## 4 · Force and mass

**What changes when the same force acts on twice the mass?**

One cart carries a 0.50 kg mass. Both carts experience 0.80 N. Set table friction to zero and predict the accelerations using a = F / m. Run at quarter speed. Pause near 0.50 s and record each speed at the same time. Divide the speed change by elapsed time. Reset and move the weight to the other cart.

At zero friction the predicted accelerations are 1.60 m/s² and 0.80 m/s². Explain why the comparison needs to end before a cart reaches the boundary.

## 5 · Domino wave

**How large a gap can the wave cross?**

Run the row once and note the last domino that falls. Reset. Select the final domino and use **Pose → Move** to increase its X position by 1 cm. Keep the first domino's tilt and spin fixed. Repeat until the last domino stays upright.

Use the difference between the last two X positions for center spacing. Subtract the 2.5 cm domino thickness to get the clear gap at the original scale. Report the largest successful gap and the smallest failed one.

## 6 · Bounce test

**How high does each ball rebound?**

All three balls start at the same height. Check their restitution settings under **Body → Material**. Predict which will rise highest. Step through the first bounce and export the trial. In each ball's Y data, find its lowest center height at contact and the first peak afterward. Subtract the contact height to get the rebound height.

For an ideal bounce, the ratio of rebound height to drop height is e², where e is the coefficient of restitution. Compare your ratios with the predictions. What does a 60 Hz sampling rate mean for the accuracy of a peak height?

## 7 · Spring oscillator

**What happens to the period if you double the stiffness?**

Start with the block on ice. Record the spring's rest length, stiffness and damping. For a nearly one-dimensional trial, lock the block's Z motion and all rotations. Run and export. Find two peaks of X position in the same direction, one complete cycle apart. Their time difference is the period. Repeat with double the stiffness and the same mass and damping.

For weak damping and an ideal horizontal spring, T ≈ 2π√(m/k). What period ratio does that predict? Now increase the damping while keeping stiffness constant. Explain how this affects the peak displacements.

## 8 · Pendulum

**Where is the ball fastest?**

Choose the front view. This pendulum uses a rod between the ball and a raised anchor. Run at quarter speed. Pause at a turning point and at the lowest point. Record the ball's speed at each position and compare the Y positions in the CSV.

For another trial, replace the rod with a rope of the same length. Keep the ball's starting position unchanged. Under what circumstances could the rope become slack?

## 9 · Seesaw

**What does the distance from the pivot change?**

The beam pivots on a post. Watch which end moves down first, then watch the falling ball land. Reset and move the block closer to the center of the beam, keeping the ball's release point and both masses fixed.

Compare the beam's angular velocity about Z just before the ball makes contact. Use the same elapsed time for both trials. Relate the initial change to the turning effect of the block's weight and its distance from the pivot.

## 10 · Conveyor line

**Does the crate reach belt speed before it passes the gate?**

Record the conveyor speed. Run the crate past the photogate and note the crossing time and speed. Reset, lower the belt friction and repeat. Leave the belt speed and the crate's starting point unchanged.

Move the photogate along the belt and repeat at three positions. Plot crossing speed against distance from the start. What would a flat section of this graph mean?

## 11 · Rolling race

**Which shape reaches the bottom first?**

The wheel and the ball have separate ramps. Verify that the inclines are equal. Place one photogate per lane just after the slopes, both at the same X position. Align each gate with the center of its lane. Run and compare the first crossing times.

Change the ramp friction on both sides. Compare linear velocity and angular velocity from the CSV. For rolling without slipping, center speed is approximately radius times angular speed. How would your observations reveal sliding?

## 12 · Chain reaction

**Can the gate speed predict how many dominoes fall?**

Run the starting design at quarter speed. Record the ramp angle, the speed shown by the photogate on the first crossing and the number of toppled dominoes. Reset and repeat at 10°, 16° and 22°. Keep the release position, ball mass and domino spacing fixed.

Watch for a second crossing after a rebound. The gate displays the most recent crossing, so pause early to record the first one. Determine whether your trials give enough evidence for a minimum speed to start the chain.

## 13 · Ohm’s law

**How does resistance affect current?**

In Circuits, open **Ohm’s law**. Check the diagram and identify the meter in series with the resistor. Keep the supply at 6 V. Predict the current through 50 Ω, 100 Ω and 200 Ω using I = V/R. Measure each current and voltage. Why does one reading stay the same?

Open the switch, record both readings, then close it again. Swap the two voltmeter leads and explain the sign of the reading.

## 14 · Series circuit

**Where does the voltage drop?**

The resistors are 100 Ω and 200 Ω. Work out the total resistance. At 6 V the supply current should be 0.020 A. Use the voltmeter to measure the first resistor, then reconnect its leads across the second. Compare the sum of the drops with the source voltage. Predict the readings after interchanging the resistance values.

## 15 · Parallel circuit

**Does charge take only the lower resistance path?**

Keep both resistors at their starting values. Use **Diagram** to trace the two paths. Read the current in each resistor's properties and the total on the ammeter. Check whether their sum equals the measured total. Remove one branch lead by tapping the wire. Predict and observe the voltage across the remaining branch. Undo that change.

## 16 · Lamp dimmer

**How does the rheostat change lamp power?**

Open **Lamp dimmer**. Keep the lamp at 60 Ω and the battery at 6 V. Try rheostat settings of 10 Ω, 50 Ω and 150 Ω. For each one record current, lamp voltage, lamp power and relative brightness. Compare the power with P = VI. Why might the resistance of a physical filament lamp change when it glows?

## Design your own test

Choose **Blank table** or **Blank circuit**. Pan to an empty area and build one setup. Select it with Shift-click and use Ctrl/Cmd + D to make a second setup for comparison. Press 0 to frame both. Name the quantity you will change and the quantity you will measure. Pick at least two quantities to hold constant. Try three settings and repeat each trial. Save your design and export your data.

| Trial | Setting and unit | Prediction | Measurement | What stayed fixed? |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

Explain one pattern using your measurements. Identify a feature of the simulated apparatus that could differ from a real classroom experiment.
