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

        static void CheckTimeGraphs()
        {
            var dc=Circuit.Preset(0);
            var resistor=new CircuitTrace(dc,dc.Find(2),false);
            Near(resistor.tau,0,"Steady DC");
            Near(resistor.Value(0,1),.06,"DC start");
            Near(resistor.Value(CircuitTrace.Steps,1),.06,"DC end");
            double decay=Math.Exp(-1);
            for(int lesson=5;lesson<=6;lesson++)
            {
                var c=Circuit.Preset(lesson);
                bool cap=lesson==5;
                foreach(bool discharge in new[]{false,true})
                {
                    var t=new CircuitTrace(c,c.Find(6),discharge);
                    Require(t.canDischarge && t.discharging==discharge,"Correct return path");
                    Near(t.tau,cap ? 1 : .1,"Time constant");
                    double fraction=discharge ? decay : 1-decay;
                    double residual=discharge ? -decay : decay;
                    Near(t.Value(100,0),6*(cap ? fraction : residual),"Terminal voltage at one time constant");
                    Near(t.Value(100,1),cap ? .006*residual : .6*fraction,"Branch current");
                    Near(t.Value(100,3),(cap ? .018 : .18)*fraction*fraction,"Stored energy");
                    if(cap) Near(t.Value(100,4),.006*fraction,"Plate charge");
                    Near(new CircuitTrace(c,c.Find(3),discharge).Value(100,1),t.Value(100,1),"Ammeter trace");
                    Near(new CircuitTrace(c,c.Find(4),discharge).Value(100,0),t.Value(100,0),"Voltmeter trace");
                    var traces=c.parts.ConvertAll(d=>new CircuitTrace(c,d,discharge));
                    for(int sample=0;sample<=CircuitTrace.Steps;sample++)
                    {
                        double balance=0;
                        foreach(var tr in traces) balance+=tr.Value(sample,2)*(tr.target.kind==DeviceKind.Battery ? -1 : 1);
                        Near(balance,0,"Instantaneous power balance");
                    }
                    Require(c.Find(5).closed && !c.Find(7).closed,"Trace cannot mutate the circuit");
                    Near(c.Find(6).Energy,cap ? .018 : .18,"Trace cannot change the live meter");
                }
            }
            // A custom divider drives a capacitor. Both branches contribute
            // to the equivalent resistance, even the resistor across the port.
            var divider=Circuit.Preset(5);
            var load=divider.Add(DeviceKind.Resistor);
            load.value=1000;
            divider.Connect(load.id*2,12);
            divider.Connect(load.id*2+1,13);
            var trace=new CircuitTrace(divider,divider.Find(6),false);
            Require(!trace.canDischarge,"Custom circuit has no preset switching sequence");
            Near(trace.tau,.5,"Thevenin resistance");
            Near(trace.Value(100,0),3*(1-decay),"Divider response");
            divider.Add(DeviceKind.Inductor);
            Near(new CircuitTrace(divider,divider.Find(6),false).tau,0,"Multiple storage elements use steady DC");
        }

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

            // All extension presets retain their original pin IDs. A closed
            // source switch and an open return switch set the DC endpoint.
            for(int i=5; i<=10; i++)
            {
                var c = Circuit.Preset(i);
                Require(!c.fault, Circuit.Names[i]);
                double balance = 0;
                foreach(var p in c.parts)
                {
                    balance += p.kind==DeviceKind.Battery ? -p.power : p.power;
                    foreach(var q in c.parts)
                        Require(p==q || !p.Overlaps(q.x,q.z,q.yaw,q), "Preset spacing");
                }
                Near(balance,0,"Extended circuit power balance");
                if(i==5 || i==6)
                {
                    bool cap=i==5;
                    Near(c.Find(3).current,cap?0:.6,"Steady current");
                    Near(c.Find(4).voltage,cap?6:0,"Steady voltage");
                    Near(c.Find(6).Charge,cap?.006:0,"Capacitor charge");
                    Near(c.Find(6).Energy,cap?.018:.18,"Energy");
                    c.Find(7).closed=true;
                    c.Solve();
                    Require(c.fault,"Do not bypass the supply");
                    c.Find(5).closed=false;
                    c.Solve();
                    Require(!c.fault && !c.Find(6).floating,"Closed discharge path");
                    Near(c.Find(6).Energy,0,"Discharged after settling");
                }
            }
            CheckTimeGraphs();
            var led=Circuit.Preset(7);
            Near(led.Find(6).current,4.0/340,"Forward LED slope");
            led.Find(6).kind=DeviceKind.Diode;
            led.Solve();
            Near(led.Find(6).current,5.3/331,"Silicon diode");
            led.Find(1).value=1;
            led.Find(6).kind=DeviceKind.LED;
            led.Solve();
            Near(led.Find(6).current,0,"LED below threshold");
            var sensor=Circuit.Preset(8);
            Near(sensor.Find(4).voltage,1.5,"Balanced thermistor divider");
            sensor.Find(6).value=50; sensor.Solve();
            Require(sensor.Find(4).voltage<1.5,"NTC resistance falls as the temperature rises");
            sensor=Circuit.Preset(9);
            Near(sensor.Find(4).voltage,3,"Balanced light divider");
            sensor.Find(6).value=1000; sensor.Solve();
            Require(sensor.Find(4).voltage<3,"LDR resistance falls as illuminance rises");
            var protection=Circuit.Preset(10);
            Require(protection.Find(6).tripped,"Fuse opens above rating");
            Near(protection.Find(3).current,0,"Blown fuse");
            protection.Find(6).value=120;
            protection.Solve();
            Require(!protection.Find(6).tripped,"Fuse reset at its rated current");
            Near(protection.Find(3).current,.12,"Intact fuse");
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
