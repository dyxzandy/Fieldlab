using System;
using System.Collections.Generic;

namespace Fieldlab
{
    public enum DeviceKind { Battery, Resistor, Rheostat, Ammeter, Voltmeter, Switch, Lamp, Capacitor, Inductor, Diode, LED, Fuse, Thermistor, LDR }

    [Serializable]
    public sealed class Device
    {
        public int id, yaw;
        public DeviceKind kind;
        public float x, z, value;
        public float scaleX = 1, scaleY = 1, scaleZ = 1;
        public bool closed;
        [NonSerialized] public double voltage, current, power;
        [NonSerialized] public bool floating, tripped;
        [NonSerialized] internal bool conducting;
        public bool Junction => kind == DeviceKind.Diode || kind == DeviceKind.LED;
        public bool Storage => kind == DeviceKind.Capacitor || kind == DeviceKind.Inductor;
        public double Threshold => kind == DeviceKind.LED ? 2 : .7;
        public double Charge => kind == DeviceKind.Capacitor ? 1e-6*value*voltage : 0;
        public double Energy => kind == DeviceKind.Capacitor ? .5*Charge*voltage :
            kind == DeviceKind.Inductor ? .0005*value*current*current : 0;
        public double Resistance => kind == DeviceKind.Thermistor ?
            1000*Math.Exp(3950*(1/(value+273.15)-1/298.15)) :
            kind == DeviceKind.LDR ? 1000*Math.Pow(100.0/value,.7) : value;
        public float Minimum => kind == DeviceKind.Fuse ? 10 : kind == DeviceKind.Thermistor ? 0 : 1;
        public float Maximum => kind == DeviceKind.Battery ? 12 : kind == DeviceKind.Rheostat ? 500 :
            kind == DeviceKind.Thermistor ? 100 : kind == DeviceKind.Fuse ? 2000 :
            Storage || kind == DeviceKind.LDR ? 10000 : 1000;
        public bool Adjustable => Load || Storage || kind == DeviceKind.Battery || kind == DeviceKind.Fuse;
        public string Unit => kind == DeviceKind.Battery ? "V" : kind == DeviceKind.Capacitor ? "µF" :
            kind == DeviceKind.Inductor ? "mH" : kind == DeviceKind.Fuse ? "mA" :
            kind == DeviceKind.Thermistor ? "°C" : kind == DeviceKind.LDR ? "lx" : "ohm";
        public string Setting => kind == DeviceKind.Battery ? "Source voltage" :
            kind == DeviceKind.Capacitor ? "Capacitance" : kind == DeviceKind.Inductor ? "Inductance" :
            kind == DeviceKind.Fuse ? "Rating" : kind == DeviceKind.Thermistor ? "Temperature" :
            kind == DeviceKind.LDR ? "Illuminance" : "Resistance";
        public string ShortValue => value.ToString("0.##",System.Globalization.CultureInfo.InvariantCulture)+" "+Unit;
        public string Title => kind.ToString() + " " + id.ToString("00");
        public bool Load => kind == DeviceKind.Resistor || kind == DeviceKind.Rheostat || kind == DeviceKind.Lamp ||
            kind == DeviceKind.Thermistor || kind == DeviceKind.LDR;
        const double Deg = Math.PI / 180;
        public static bool ValidScale(float scale) => scale >= .5f && scale <= 2.5f;
        public bool ValidateSize()
        {
            // JsonUtility can leave absent fields at zero in older designs.
            if (scaleX == 0 && scaleY == 0 && scaleZ == 0) scaleX = scaleY = scaleZ = 1;
            return ValidScale(scaleX) && ValidScale(scaleY) && ValidScale(scaleZ);
        }
        public float Height => scaleY * (kind == DeviceKind.Lamp ? .119f :
            kind == DeviceKind.Switch && !closed ? .107f : kind == DeviceKind.Battery || kind == DeviceKind.Capacitor || kind == DeviceKind.LED ? .085f :
            kind == DeviceKind.Ammeter || kind == DeviceKind.Voltmeter ? .051f : .068f);
        float RadiusX => .135f * scaleX;
        float RadiusZ => .075f * scaleZ;
        float Extent(int degrees) => (float)(RadiusX * Math.Abs(Math.Cos(degrees * Deg)) +
            RadiusZ * Math.Abs(Math.Sin(degrees * Deg)));
        public float HalfX => Extent(yaw);
        public float HalfZ => Extent(yaw + 90);

        // Compare the stretched bases along all four local axes.
        // Angled devices can sit flush together without their boxes snagging.
        public bool Overlaps(float otherX,float otherZ,int otherYaw,Device other = null)
        {
            double dx = otherX - x, dz = otherZ - z;
            double hx = other?.RadiusX ?? .135f, hz = other?.RadiusZ ?? .075f;
            double c = Math.Cos(yaw * Deg), s = Math.Sin(yaw * Deg);
            double u = Math.Cos(otherYaw * Deg), v = Math.Sin(otherYaw * Deg);
            double along = Math.Abs(c*u+s*v), across = Math.Abs(c*v-s*u);
            const double tolerance = .000001;
            return Math.Abs(c*dx-s*dz) < RadiusX + hx*along + hz*across - tolerance &&
                Math.Abs(s*dx+c*dz) < RadiusZ + hx*across + hz*along - tolerance &&
                Math.Abs(u*dx-v*dz) < hx + RadiusX*along + RadiusZ*across - tolerance &&
                Math.Abs(v*dx+u*dz) < hz + RadiusX*across + RadiusZ*along - tolerance;
        }

        public Device() { }
        public Device(int id, DeviceKind kind, float x = 0, float z = 0, int yaw = 0)
        {
            this.id = id;
            this.kind = kind;
            this.x = x;
            this.z = z;
            this.yaw = yaw;
            switch (kind)
            {
                case DeviceKind.Battery: value = 6; break;
                case DeviceKind.Resistor: value = 100; break;
                case DeviceKind.Rheostat: value = 50; break;
                case DeviceKind.Lamp: value = 60; break;
                case DeviceKind.Capacitor: value = 1000; break;
                case DeviceKind.Inductor: value = 500; break;
                case DeviceKind.Fuse: value = 250; break;
                case DeviceKind.Thermistor: value = 25; break;
                case DeviceKind.LDR: value = 100; break;
            }
        }
    }

    [Serializable]
    public sealed class Lead
    {
        // The red terminal is 2 * device ID. The black terminal is 2 * ID + 1.
        public int a, b;
    }

    /// <summary>
    /// Steady-state DC. Leads share a node, meters are ideal, and lamps use a
    /// fixed resistance. A positive battery current means power is delivered.
    /// </summary>
    [Serializable]
    public sealed class Circuit
    {
        public List<Device> parts = new List<Device>();
        public List<Lead> wires = new List<Lead>();
        public int lesson;
        [NonSerialized] public bool fault;
        [NonSerialized] public string status;
        // Keep save IDs stable. Only these ordered IDs appear as experiments.
        public static readonly int[] CoreLessons = { 0, 3, 1, 2, 5, 6, 7, 8, 9, 10 };
        public static readonly string[] Names = {
            "Ohm’s law",
            "Series circuits",
            "Parallel circuits",
            "Electric power",
            "Blank circuit",
            "RC charging", "RL circuit", "LED circuit", "Temperature sensor", "Light sensor", "Fuse protection"
        };
        public static readonly string[] Questions = {
            "How does voltage affect current at a fixed resistance?",
            "How is voltage shared by two resistors in series?",
            "How do the branch currents compare with the total?",
            "How does the rheostat change the lamp’s power?",
            "Add a battery and a load, then connect the terminals.",
            "How do resistance and capacitance affect charging time?",
            "How does inductance affect the rise in current?",
            "How does series resistance affect LED current?",
            "How does heat affect the voltage across a thermistor?",
            "What happens to the sensor voltage in brighter light?",
            "Which current rating keeps the fuse intact?"
        };

        public static Circuit Preset(int lesson)
        {
            var c = new Circuit { lesson = lesson };
            if (lesson >= 0 && lesson < 4)
            {
                bool pair = lesson == 1 || lesson == 3, parallel = lesson == 2, dimmer = lesson == 3;
                float x = pair ? .012f : .045f, z = parallel ? -.205f : -.115f;
                c.parts.Add(new Device(1, DeviceKind.Battery, -.545f, z, 90));
                c.parts.Add(new Device(2, dimmer ? DeviceKind.Rheostat : DeviceKind.Resistor, x, .245f));
                c.parts.Add(new Device(3, DeviceKind.Ammeter, .50f, z - .108f, 180));
                c.parts.Add(new Device(4, DeviceKind.Voltmeter, dimmer ? .35f : x, parallel ? -.166f : .015f));
                c.parts.Add(new Device(5, DeviceKind.Switch, -.315f, .245f) { closed = true });
                if (lesson != 0)
                {
                    var p = new Device(6, dimmer ? DeviceKind.Lamp : DeviceKind.Resistor,
                        parallel ? x : .35f, parallel ? .04f : .245f);
                    if (!dimmer) p.value = 200;
                    c.parts.Add(p);
                }
                void Join(int a, int b) => c.wires.Add(new Lead { a = a, b = b });
                Join(2, 10);
                Join(11, 4);
                if (pair) Join(5, 12);
                if (parallel) { Join(4, 12); Join(5, 13); }
                Join(lesson == 0 ? 5 : 13, 6);
                Join(7, 3);
                int measured = dimmer || parallel ? 12 : 4;
                Join(measured, 8);
                Join(measured + 1, 9);
            }
            if (lesson >= 5 && lesson <= 10)
            {
                var devices = new[] { DeviceKind.Capacitor, DeviceKind.Inductor, DeviceKind.LED,
                    DeviceKind.Thermistor, DeviceKind.LDR, DeviceKind.Fuse };
                float[] ohms = {1000,10,330,1000,1000,50};
                c.parts.Add(new Device(1, DeviceKind.Battery, -.525f, -.09f, 90) { value = lesson == 8 ? 3 : 6 });
                c.parts.Add(new Device(2, DeviceKind.Resistor, .015f, .245f) { value = ohms[lesson-5] });
                c.parts.Add(new Device(3, DeviceKind.Ammeter, .015f, -.245f, 180));
                c.parts.Add(new Device(4, DeviceKind.Voltmeter, .015f, 0));
                c.parts.Add(new Device(5, DeviceKind.Switch, -.33f, .245f) { closed = true });
                var target = new Device(6, devices[lesson-5], .49f, 0, 90);
                if (lesson == 6) target.value = 1000;
                if (lesson == 10) target.value = 100;
                c.parts.Add(target);
                void Join(int a, int b) => c.wires.Add(new Lead { a = a, b = b });
                Join(2,10); Join(11,4); Join(5,12); Join(13,6); Join(7,3); Join(12,8); Join(13,9);
                if (lesson == 5 || lesson == 6)
                {
                    c.parts.Add(new Device(7, DeviceKind.Switch, -.315f, -.05f, 90));
                    Join(4,14); Join(15,3);
                }
            }
            c.Solve();
            return c;
        }

        public Device Find(int id) => parts.Find(p => p.id == id);

        public const int Limit = 40;
        public const float CanvasLimit = 10000f;
        public Device Add(DeviceKind kind,float centerX=0,float centerZ=0)
        {
            if (parts.Count >= Limit) return null;
            int id = 1;
            foreach (var other in parts) id = Math.Max(id, other.id + 1);
            var p = new Device(id, kind);
            foreach (float gap in new[] { .035f, .004f })
            foreach (int yaw in new[] { 0, 90 })
            {
                p.yaw = yaw;
                if (!Place(p, gap, centerX, centerZ)) continue;
                parts.Add(p);
                Solve();
                return p;
            }
            return null;
        }

        // A slider gesture always starts from the original center. Move just the
        // edited component to an open spot if it outgrows the available space.
        public bool Resize(Device p, float sx, float sy, float sz, float centerX, float centerZ)
        {
            if (p == null || !parts.Contains(p) || !Device.ValidScale(sx) ||
                !Device.ValidScale(sy) || !Device.ValidScale(sz) ||
                !(Math.Abs(centerX)<=CanvasLimit && Math.Abs(centerZ)<=CanvasLimit)) return false;
            float oldX = p.scaleX, oldZ = p.scaleZ;
            p.scaleX = sx; p.scaleZ = sz;
            if (!parts.Exists(q => q != p && q.Overlaps(centerX,centerZ,p.yaw,p)))
            {
                p.x = centerX; p.z = centerZ;
            }
            else if (!Place(p,.008f,centerX,centerZ))
            {
                p.scaleX = oldX; p.scaleZ = oldZ;
                return false;
            }
            p.scaleY = sy;
            return true;
        }

        // Look for an empty area at the centre or beside any existing piece.
        bool Place(Device p, float gap, float centerX, float centerZ)
        {
            var xs = new List<float> { centerX };
            var zs = new List<float> { centerZ };
            var blocked = new List<(float x,float z,float dx,float dz)>();
            float hx=p.HalfX, hz=p.HalfZ;
            foreach (var q in parts)
            {
                if (q == p) continue;
                float dx = hx + q.HalfX + gap, dz = hz + q.HalfZ + gap;
                blocked.Add((q.x,q.z,dx,dz));
                xs.Add(q.x - dx); xs.Add(q.x + dx);
                zs.Add(q.z - dz); zs.Add(q.z + dz);
            }
            float best = float.PositiveInfinity;
            foreach (float x in xs)
            foreach (float z in zs)
            {
                float score = (x-centerX)*(x-centerX) + (z-centerZ)*(z-centerZ);
                if (Math.Abs(x) > CanvasLimit || Math.Abs(z) > CanvasLimit || score >= best) continue;
                bool clear = true;
                foreach (var q in blocked)
                {
                    if (Math.Abs(x - q.x) >= q.dx - .000001 ||
                        Math.Abs(z - q.z) >= q.dz - .000001) continue;
                    clear = false;
                    break;
                }
                if (!clear) continue;
                best = score;
                p.x = x; p.z = z;
            }
            return !float.IsInfinity(best);
        }

        public void Remove(int id)
        {
            parts.RemoveAll(p => p.id == id);
            wires.RemoveAll(w => w.a / 2 == id || w.b / 2 == id);
            Solve();
        }

        public bool Connect(int a, int b)
        {
            if (wires.Count >= 240 || a == b || a < 2 || b < 2 || Find(a / 2) == null || Find(b / 2) == null ||
                wires.Exists(w => w.a == a && w.b == b || w.a == b && w.b == a)) return false;
            wires.Add(new Lead { a = a, b = b });
            Solve();
            return true;
        }

        public void Disconnect(int index)
        {
            if (index >= 0 && index < wires.Count) wires.RemoveAt(index);
            Solve();
        }

        sealed class Sets
        {
            readonly int[] parent;
            public Sets(int n)
            {
                parent = new int[n];
                for (int i = 0; i < n; ++i) parent[i] = i;
            }
            public int Root(int x)
            {
                while (x != parent[x]) x = parent[x] = parent[parent[x]];
                return x;
            }
            public bool Join(int a, int b)
            {
                a = Root(a); b = Root(b);
                if (a == b) return false;
                parent[b] = a;
                return true;
            }
        }

        sealed class Branch
        {
            public Device p;
            public int a, b, row = -1;
        }

        void Fail(string message)
        {
            fault = true;
            status = message;
        }
        static double Clean(double v) => Math.Abs(v) < 1e-10 ? 0 : v;

        internal int Revision { get; private set; }

        public void Solve()
        {
            ++Revision;
            foreach (var d in parts) { d.tripped = false; d.conducting = false; }
            // A change to the wiring or component values resets the fuse.
            // Test one branch at a time, then recompute all currents.
            for (int round=0; round<=parts.Count; ++round)
            {
                bool ready=false;
                for (int iteration=0; iteration<48; ++iteration)
                {
                    SolveLinear();
                    if (fault) return;
                    Device worst=null;
                    double delta=0;
                    foreach (var d in parts)
                    {
                        if (!d.Junction) continue;
                        double mismatch = (d.voltage-d.Threshold)*(d.conducting ? -1 : 1);
                        if (mismatch<=1e-10) continue;
                        if (iteration<8) d.conducting=!d.conducting;
                        if (Math.Abs(d.voltage-d.Threshold)>delta || worst==null)
                        {
                            worst=d;
                            delta=Math.Abs(d.voltage-d.Threshold);
                        }
                    }
                    if (worst==null) { ready=true; break; }
                    if (iteration>=8) worst.conducting=!worst.conducting;
                }
                if (!ready) { Fail("Check diode connections"); return; }
                Device trip=null;
                double ratio=1+1e-8;
                foreach (var d in parts)
                {
                    if (d.kind != DeviceKind.Fuse || d.tripped) continue;
                    if (Math.Abs(d.voltage)>1e-9) { trip=d; break; }
                    double load=Math.Abs(d.current)*1000/d.value;
                    if (load>ratio) { trip=d; ratio=load; }
                }
                if (trip==null)
                {
                    if (parts.Exists(p=>p.tripped)) status="Fuse tripped";
                    return;
                }
                trip.tripped=true;
            }
            Fail("Check fuses");
        }

        void SolveLinear()
        {
            fault = false;
            status = "";
            int n = parts.Count * 2;
            var terminal = new Dictionary<int, int>();
            foreach (var p in parts)
            {
                p.voltage = p.current = p.power = 0;
                p.floating = false;
            }
            for (int i = 0; i < parts.Count; ++i)
            {
                var p = parts[i];
                if (p.id < 1 || p.id > int.MaxValue / 2 || terminal.ContainsKey(2*p.id) ||
                    !Enum.IsDefined(typeof(DeviceKind), p.kind))
                { Fail("Check components"); return; }
                if (p.Adjustable && (float.IsNaN(p.value) || float.IsInfinity(p.value) ||
                    (p.kind==DeviceKind.Thermistor ? p.value<0 : p.value<=0)))
                { Fail("Check component values"); return; }
                terminal.Add(2*p.id, 2*i);
                terminal.Add(2*p.id + 1, 2*i + 1);
            }

            // Separate equivalence relations for copper, conducting islands
            // and ideal voltage constraints. The voltmeter never joins nodes.
            var copper = new Sets(n);
            var islands = new Sets(n);
            var ideal = new Sets(n);
            foreach (var w in wires)
            {
                if (!terminal.TryGetValue(w.a, out int a) || !terminal.TryGetValue(w.b, out int b))
                { Fail("Check connections"); return; }
                copper.Join(a, b);
            }
            var branches = new List<Branch>();
            for (int i = 0; i < parts.Count; ++i)
            {
                var d = new Branch { p = parts[i], a = copper.Root(2*i), b = copper.Root(2*i+1) };
                branches.Add(d);
                if (d.p.Load || d.p.Junction) islands.Join(d.a, d.b);
            }

            // At steady state capacitors are open branches and inductors
            // impose zero voltage. Bypassed meters have no unique current.
            var sources = new List<Branch>();
            foreach (var kind in new[] { DeviceKind.Switch, DeviceKind.Ammeter, DeviceKind.Inductor })
            foreach (var d in branches)
            {
                if (d.p.kind != kind || kind == DeviceKind.Switch && !d.p.closed) continue;
                if (!ideal.Join(d.a, d.b))
                {
                    if (kind == DeviceKind.Ammeter) { Fail("Ammeter bypassed"); return; }
                    if (kind == DeviceKind.Inductor) { Fail("Inductor bypassed or in an ideal loop"); return; }
                    continue;
                }
                islands.Join(d.a, d.b);
                sources.Add(d);
            }
            foreach (var d in branches)
                if (d.p.kind == DeviceKind.Battery && ideal.Root(d.a) == ideal.Root(d.b))
                { Fail("Short circuit"); return; }
            foreach (var d in branches)
            {
                if (d.p.kind != DeviceKind.Battery) continue;
                if (!ideal.Join(d.a, d.b)) { Fail("Ideal source loop"); return; }
                islands.Join(d.a, d.b);
                sources.Add(d);
            }

            // Insert ideal fuses last. A fuse directly across a source
            // is omitted from the ideal loop, then trips on its voltage.
            foreach (var d in branches)
            {
                if (d.p.kind!=DeviceKind.Fuse || d.p.tripped || !ideal.Join(d.a,d.b)) continue;
                islands.Join(d.a,d.b); sources.Add(d);
            }

            // Modified nodal analysis. Each island gets one reference
            // potential. Each independent ideal source adds one current.
            int size = 0;
            var node = new Dictionary<int, int>();
            var grounds = new HashSet<int>();
            void Register(int t)
            {
                if (!node.ContainsKey(t)) node.Add(t, grounds.Add(islands.Root(t)) ? -1 : size++);
            }
            foreach (var d in branches) { Register(d.a); Register(d.b); }
            foreach (var d in sources) d.row = size++;
            var matrix = new double[size, size + 1];
            void Stamp(int i, int j, double value)
            {
                if (i >= 0 && j >= 0) matrix[i,j] += value;
            }
            foreach (var d in branches)
            {
                int i = node[d.a], j = node[d.b], row = d.row;
                if (d.p.Load || d.p.Junction)
                {
                    var p = d.p;
                    // Piecewise-linear diodes. The tiny off conductance fixes
                    // the reference for nodes reachable only through a diode.
                    double g = p.Load ? 1.0 / p.Resistance :
                        !p.conducting ? 1e-12 : p.kind == DeviceKind.LED ? .1 : 1;
                    Stamp(i,i,g); Stamp(j,j,g); Stamp(i,j,-g); Stamp(j,i,-g);
                    if (p.Junction && p.conducting)
                    {
                        Stamp(i,size,g*p.Threshold);
                        Stamp(j,size,-g*p.Threshold);
                    }
                }
                else if (row >= 0)
                {
                    Stamp(i,row,1); Stamp(row,i,1); Stamp(j,row,-1); Stamp(row,j,-1);
                    if (d.p.kind == DeviceKind.Battery) matrix[row,size] = d.p.value;
                }
            }
            double[] values = Eliminate(matrix);
            if (values == null) { Fail("Check circuit"); return; }
            double Volts(int t) => node[t] < 0 ? 0 : values[node[t]];
            foreach (var d in branches)
            {
                var p = d.p;
                p.floating = islands.Root(d.a) != islands.Root(d.b);
                p.voltage = p.floating ? 0 : Clean(Volts(d.a) - Volts(d.b));
                double amps = d.row >= 0 ? values[d.row] : p.Load ? p.voltage / p.Resistance :
                    p.Junction && p.conducting ? Math.Max(0,p.voltage-p.Threshold)/(p.kind==DeviceKind.LED?10:1) : 0;
                p.current = Clean(p.kind == DeviceKind.Battery ? -amps : amps);
                p.power = Clean(p.voltage * p.current);
            }
            status = parts.Count == 0 ? "Add a component" :
                !parts.Exists(p => p.kind == DeviceKind.Battery) ? "Add a battery" :
                parts.Exists(p => p.kind == DeviceKind.Voltmeter && p.floating) ? "Meter disconnected" :
                parts.Exists(p => p.current != 0) ? "Current flowing" :
                parts.Exists(p => p.kind == DeviceKind.Capacitor && p.Energy>0) ? "Capacitor charged" : "Open circuit";
        }

        // Solve the small dense augmented system by partial pivoting.
        static double[] Eliminate(double[,] a)
        {
            int n = a.GetLength(0);
            for (int col = 0; col < n; ++col)
            {
                int k = col;
                for (int j = col + 1; j < n; ++j)
                    if (Math.Abs(a[j,col]) > Math.Abs(a[k,col])) k = j;
                if (Math.Abs(a[k,col]) < 1e-16) return null;
                if (k != col)
                    for (int j = col; j <= n; ++j)
                    {
                        double tmp = a[col,j];
                        a[col,j] = a[k,j]; a[k,j] = tmp;
                    }
                for (int i = col + 1; i < n; ++i)
                {
                    double factor = a[i,col] / a[col,col];
                    if (factor == 0) continue;
                    for (int j = col + 1; j <= n; ++j) a[i,j] -= factor * a[col,j];
                }
            }
            var result = new double[n];
            for (int i = n-1; i >= 0; --i)
            {
                double v = a[i,n];
                for (int j = i+1; j < n; ++j) v -= result[j] * a[i,j];
                result[i] = v / a[i,i];
                if (double.IsNaN(result[i]) || double.IsInfinity(result[i])) return null;
            }
            return result;
        }
    }

    // Exact response of a linear network with one storage device. Two static
    // solves give its Thevenin resistance and the voltage/current on every
    // branch as an affine function of the storage device's terminal voltage.
    // Always solve a copy so the live meters keep their steady-state readings.
    public sealed class CircuitTrace
    {
        public const int Steps = 500;
        public readonly Device target;
        public readonly bool canDischarge, discharging;
        public readonly string note;
        public readonly double tau;
        public double Duration => tau > 0 ? 5*tau : 5;
        public int Channels => target.kind==DeviceKind.Capacitor ? 5 : target.Storage ? 4 : 3;
        public string Mode => tau==0 ? "Steady DC" : discharging ? "Discharge" : "Energize";
        readonly double vFinal, iFinal, vDelta, iDelta;

        // Only the two original switched layouts guarantee a safe return
        // path and a known initial state for the discharge experiment.
        static bool HasReturnPath(Circuit c)
        {
            if(c.lesson!=5 && c.lesson!=6) return false;
            var reference=Circuit.Preset(c.lesson);
            if(c.parts.Count!=reference.parts.Count || c.wires.Count!=reference.wires.Count) return false;
            foreach(var p in reference.parts)
                if(c.Find(p.id)?.kind!=p.kind) return false;
            foreach(var w in reference.wires)
                if(!c.wires.Exists(k=>k.a==w.a && k.b==w.b || k.a==w.b && k.b==w.a)) return false;
            return true;
        }

        public CircuitTrace(Circuit circuit, Device selected, bool discharge)
        {
            target=selected;
            vFinal=target.voltage;
            iFinal=target.current;
            note="Constant DC readings are horizontal. Add a capacitor or inductor for a time response.";
            if(circuit.fault) { note="Check the wiring before taking readings."; return; }
            var storage=circuit.parts.Find(d=>d.Storage);
            if(storage==null) return;
            if(circuit.parts.Exists(d=>d.Storage && d!=storage || d.Junction || d.kind==DeviceKind.Fuse))
            {
                note="Steady DC only. Time response requires one capacitor or inductor, linear loads and no fuse.";
                return;
            }

            canDischarge=HasReturnPath(circuit);
            discharging=canDischarge && discharge;
            var copy=new Circuit { wires=circuit.wires };
            foreach(var d in circuit.parts)
                copy.parts.Add(new Device(d.id,d.kind){ value=d.value, closed=d.closed });
            if(discharging)
            {
                copy.Find(5).closed=false;
                copy.Find(7).closed=true;
            }
            var port=copy.Find(storage.id);
            var observed=copy.Find(target.id);
            port.kind=DeviceKind.Capacitor; // Open circuit at steady DC
            copy.Solve();
            note="Steady DC only. Check the return path and include resistance in the storage loop.";
            if(copy.fault || port.floating) return;
            double open=port.voltage, vOpen=observed.voltage, iOpen=observed.current;
            port.kind=DeviceKind.Battery;
            port.value=open<1 ? 2 : .5f; // Keep test voltage away from the open-circuit value.
            copy.Solve();
            if(copy.fault || port.current==0) return;
            double step=port.value-open, r=step/port.current;
            if(!(r>0) || double.IsInfinity(r)) return;
            double dv=(observed.voltage-vOpen)/step;
            // The battery reports delivered current. The storage element
            // instead reports current entering its marked positive post.
            double di=((observed==port ? -observed.current : observed.current)-iOpen)/step;
            bool cap=storage.kind==DeviceKind.Capacitor;
            tau=cap ? r*storage.value*1e-6 : storage.value*.001/r;
            double initial=cap ? 0 : open, final=cap ? open : 0;
            if(discharging) initial=(cap ? 1 : -1)*circuit.Find(1).value;
            vFinal=vOpen+dv*(final-open);
            iFinal=iOpen+di*(final-open);
            vDelta=dv*(initial-final);
            iDelta=di*(initial-final);
            note=discharging ? "After steady charging, the source opens and the return switch closes. The canvas stays unchanged." :
                "Starts at zero stored energy using the switches as drawn. The graph spans five time constants.";
        }

        public double Value(int sample, int channel)
        {
            double factor=tau==0 ? 0 : Math.Exp(-5.0*sample/Steps);
            double v=vFinal+vDelta*factor, i=iFinal+iDelta*factor;
            switch(channel)
            {
                case 0: return v;
                case 1: return i;
                case 2: return v*i;
                case 3: return target.kind==DeviceKind.Capacitor ? .5e-6*target.value*v*v : .0005*target.value*i*i;
                case 4: return 1e-6*target.value*v;
                default: throw new ArgumentOutOfRangeException(nameof(channel));
            }
        }
    }
}
