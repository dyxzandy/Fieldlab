using System;

namespace Fieldlab.Editor
{
    // Run the same numerical checks in the editor and in the standalone harness.
    public static class VerifyCircuit
    {
        static void Require(bool ok, string message)
        {
            if (!ok) throw new InvalidOperationException(message);
        }
        static void Near(double actual, double target, string message) =>
            Require(Math.Abs(actual - target) < 1e-8, message + " expected " + target + ", got " + actual);

#if UNITY_EDITOR
        [UnityEditor.MenuItem("Fieldlab/Test DC circuits")]
#endif
        public static void Run()
        {
            double[] currents = { .06, .02, .09, 6.0/110 };
            double[] volts = { 6, 2, 6, 360.0/110 };
            for (int i = 0; i < 4; i++)
            {
                var c = Circuit.Preset(i);
                Require(!c.fault, Circuit.Names[i]);
                Near(c.Find(1).current, currents[i], "Supply current");
                Near(c.Find(3).current, currents[i], "Ammeter");
                Near(c.Find(3).voltage, 0, "Ideal ammeter drop");
                Near(c.Find(4).voltage, volts[i], "Voltmeter");
                Near(c.Find(4).current, 0, "Ideal voltmeter draw");
                double sum = 0;
                foreach (var p in c.parts) sum += p.kind == DeviceKind.Battery ? -p.power : p.power;
                Near(sum, 0, "Power balance");
                c.Find(5).closed = false;
                c.Solve();
                Near(c.Find(1).current, 0, "Open switch current");
                Near(c.Find(5).voltage, 6, "Open switch voltage");
            }
            var ohm = Circuit.Preset(0);
            ohm.Find(2).value = 200;
            ohm.Solve();
            Near(ohm.Find(3).current, .03, "Changing R");
            Require(ohm.Connect(2, 3) && ohm.fault, "Direct short must be flagged");
            ohm.Disconnect(ohm.wires.Count - 1);
            Require(!ohm.fault && !ohm.Connect(10, 2) && !ohm.Connect(8, 8) &&
                !ohm.Connect(2, 999), "Recovery and lead validation");
            ohm.Disconnect(ohm.wires.Count - 1);
            Require(ohm.Find(4).floating, "A disconnected meter must not report a defined voltage");
            ohm.Remove(2);
            Require(!ohm.fault && ohm.Find(2) == null && ohm.wires.Count == 2, "Remove incident leads");

            var c2 = Circuit.Preset(4);
            c2.Add(DeviceKind.Battery);
            c2.Add(DeviceKind.Voltmeter);
            c2.Connect(2, 5); c2.Connect(3, 4);
            Near(c2.Find(2).voltage, -6, "Reverse polarity");
            Near(c2.Find(1).current, 0, "Non-loading voltmeter");
            c2.Add(DeviceKind.Ammeter);
            c2.Connect(2, 6); c2.Connect(3, 7);
            Require(c2.fault, "Meter across supply is a short");
            c2.Remove(3);
            c2.Add(DeviceKind.Battery);
            c2.Add(DeviceKind.Resistor);
            c2.Connect(3, 6); c2.Connect(7, 9); c2.Connect(8, 2);
            Near(c2.Find(4).current, .12, "Two series sources");
            c2.Connect(6, 7);
            Require(c2.fault, "Second supply is shorted");

            var bank = Circuit.Preset(4);
            var angled = bank.Add(DeviceKind.Resistor,33,-47);
            Require(angled.x==33 && angled.z==-47, "Add components at the view center");
            angled.yaw=45;
            Require(angled.Overlaps(33.1f,-46.9f,45) && !angled.Overlaps(33.12f,-46.88f,45),
                "Rotated bases can sit closely without overlapping");
            for (int i = 1; i < Circuit.Limit; ++i)
            {
                var p = bank.Add(DeviceKind.Resistor,33,-47);
                if (p == null) break;
                foreach (var q in bank.parts)
                    Require(p == q || Math.Abs(p.x-q.x) >= p.HalfX + q.HalfX ||
                        Math.Abs(p.z-q.z) >= p.HalfZ + q.HalfZ, "Automatic placement must avoid overlap");
            }
            Require(bank.parts.Count == Circuit.Limit && bank.Add(DeviceKind.Lamp)==null, "Respect component capacity");
#if UNITY_EDITOR
            UnityEngine.Debug.Log("Fieldlab DC circuit checks passed.");
#endif
        }
    }
}
