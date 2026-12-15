using System;
using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace Fieldlab
{
    /// <summary>Retained, table-local DC instruments. Only changed readings or
    /// components are remeshed. Moving a device repositions it and its leads.</summary>
    public sealed class CircuitArt
    {
        sealed class Unit
        {
            public Transform root, panel, faceMount;
            public DeviceKind kind;
            public Vector3 center, right, size;
            public float clearanceX, clearanceZ, height;
            public double display = double.NaN;
            public bool fault, floating;
        }

        readonly Transform table;
        readonly Dictionary<int,Unit> units = new Dictionary<int,Unit>();
        readonly List<LineRenderer> leads = new List<LineRenderer>();
        readonly List<int> removed = new List<int>();
        Transform root, selection, socket, destination;
        LineRenderer preview;

        public CircuitArt(Transform table) { this.table = table; }

        static Transform Child(Transform parent,string name)
        {
            var t = new GameObject(name).transform;
            t.SetParent(parent,false);
            return t;
        }

        static void Drop(Transform t)
        {
            if (!t) return;
            t.gameObject.SetActive(false);
            Object.Destroy(t.gameObject);
        }

        public void Clear()
        {
            Drop(root);
            root = selection = socket = destination = null;
            preview = null;
            units.Clear();
            leads.Clear();
        }

        static bool Meter(DeviceKind k) => k == DeviceKind.Ammeter || k == DeviceKind.Voltmeter;

        static double Display(Device d)
        {
            switch (d.kind)
            {
                case DeviceKind.Ammeter: return d.current;
                case DeviceKind.Voltmeter: return d.voltage;
                case DeviceKind.Switch: return d.closed ? 1 : 0;
                case DeviceKind.LED:
                case DeviceKind.Lamp: return d.power;
                case DeviceKind.Fuse: return d.tripped ? -d.value : d.value;
                default: return d.value;
            }
        }

        public void Sync(Circuit c, int selectedId, int pendingTerminal)
        {
            if (!root)
            {
                root = Child(table,"Circuit workspace");
                selection = Child(root,"Device selection");
                socket = Child(root,"Pending socket");
                LabArt.CircuitSelection(selection,socket);
            }
            removed.Clear();
            foreach (var entry in units)
            {
                var d = c.Find(entry.Key);
                if (d == null || d.kind != entry.Value.kind)
                {
                    Drop(entry.Value.root);
                    removed.Add(entry.Key);
                }
            }
            foreach (int id in removed) units.Remove(id);
            foreach (var d in c.parts)
            {
                if (!units.TryGetValue(d.id,out var unit))
                {
                    unit = new Unit { root = Child(root,d.Title), kind = d.kind };
                    units.Add(d.id,unit);
                    LabArt.DeviceMount(unit.root,d.kind);
                    unit.faceMount = Meter(d.kind) ? Child(unit.root,"Upright display") : unit.root;
                }
                unit.center = unit.root.localPosition = new Vector3(d.x,0,d.z);
                unit.root.localRotation = Quaternion.AngleAxis(d.yaw, Vector3.up);
                unit.size = unit.root.localScale = new Vector3(d.scaleX,d.scaleY,d.scaleZ);
                unit.height = d.Height;
                unit.right = unit.root.localRotation * Vector3.right;
                unit.clearanceX = Mathf.Abs(unit.right.x)*.087f*d.scaleX + Mathf.Abs(unit.right.z)*.071f*d.scaleZ;
                unit.clearanceZ = Mathf.Abs(unit.right.z)*.087f*d.scaleX + Mathf.Abs(unit.right.x)*.071f*d.scaleZ;
                double value = Display(d);
                if (!unit.panel || !value.Equals(unit.display) || unit.fault != c.fault ||
                    unit.floating != d.floating)
                {
                    Drop(unit.panel);
                    unit.panel = Child(unit.faceMount,"Instrument");
                    LabArt.DeviceFace(unit.panel,d,c.fault);
                    unit.display = value;
                    unit.fault = c.fault;
                    unit.floating = d.floating;
                }
                // Undo the uneven stretch before counter-rotating a meter's
                // digits, so their proportions stay readable at any yaw.
                if (Meter(d.kind))
                {
                    float fit = Mathf.Min(d.scaleX,d.scaleZ);
                    unit.faceMount.localScale = new Vector3(fit/d.scaleX,1,fit/d.scaleZ);
                    unit.panel.localRotation = Quaternion.Inverse(unit.root.localRotation);
                }
            }

            bool chosen = units.TryGetValue(selectedId,out var current);
            selection.gameObject.SetActive(chosen);
            if (chosen)
            {
                selection.localPosition = current.root.localPosition;
                selection.localRotation = current.root.localRotation;
                selection.localScale = current.size;
            }
            bool waiting = units.TryGetValue(pendingTerminal / 2,out var pending) && pendingTerminal >= 0;
            socket.gameObject.SetActive(waiting);
            if (waiting) PositionRing(socket,pending,pendingTerminal);

            while (leads.Count > c.wires.Count)
            {
                Drop(leads[leads.Count - 1].transform);
                leads.RemoveAt(leads.Count - 1);
            }
            for (int i = 0; i < c.wires.Count; ++i)
            {
                var wire = c.wires[i];
                if (i == leads.Count) leads.Add(NewLead("Lead " + (i+1)));
                var line = leads[i];
                if (!units.TryGetValue(wire.a/2,out var a) || !units.TryGetValue(wire.b/2,out var b))
                {
                    line.enabled = false; continue;
                }
                if (!line.enabled) line.enabled = true;
                line.startColor = line.endColor = WireColor(a,wire.a,b,wire.b,i);
                Route(line,a,wire.a,b,wire.b);
            }
        }

        static Color32 WireColor(Unit a,int x,Unit b,int y,int index)
        {
            if (a.kind == DeviceKind.Battery || b.kind == DeviceKind.Battery)
                return ((a.kind == DeviceKind.Battery ? x : y) & 1) == 0 ?
                    new Color32(232,49,65,24) : new Color32(26,42,65,24);
            if (a.kind == DeviceKind.Voltmeter || b.kind == DeviceKind.Voltmeter)
                return ((a.kind == DeviceKind.Voltmeter ? x : y) & 1) == 0 ?
                    new Color32(235,137,22,24) : new Color32(41,96,203,24);
            return index % 2 == 0 ? new Color32(126,62,211,28) : new Color32(0,154,139,24);
        }

        static Vector3 Outward(Unit unit,int key) =>
            (key & 1) == 0 ? -unit.right : unit.right;
        static Vector3 Port(Unit unit,int key) =>
            unit.center + .105f * unit.size.x * Outward(unit,key) + Vector3.up * (.050f * unit.size.y);
        static void PositionRing(Transform ring,Unit unit,int terminal)
        {
            ring.localPosition = Port(unit,terminal);
            ring.localRotation = unit.root.localRotation;
            ring.localScale = unit.size;
        }

        const int Segments = 32;
        static readonly float[] Bends = { 0,.075f,-.075f,.15f,-.15f,.24f,-.24f,.34f,-.34f };
        readonly Vector3[] straight = new Vector3[Segments+1];
        readonly Vector3[] path = new Vector3[Segments+1];

        LineRenderer NewLead(string label)
        {
            var lead = Child(root,label).gameObject.AddComponent<LineRenderer>();
            lead.sharedMaterial = LabArt.CircuitMaterial;
            lead.useWorldSpace = false;
            lead.generateLightingData = true;
            lead.numCapVertices = 3;
            lead.numCornerVertices = 2;
            lead.widthMultiplier = .009f;
            lead.positionCount = Segments + 1;
            lead.shadowCastingMode = ShadowCastingMode.On;
            return lead;
        }

        // Try the most direct lead first. Bow it to one side when a direct
        // path would cross a module, keeping both socket tangents unchanged.
        void Route(LineRenderer line,Unit ua,int ka,Unit ub,int kb)
        {
            var a = Port(ua,ka);
            var b = Port(ub,kb);
            Vector3 side = Vector3.Cross(b-a,Vector3.up).normalized;
            float reach = Mathf.Clamp(Vector3.Distance(a,b)*.48f,.04f,.20f);
            Vector3 c = a + Outward(ua,ka)*reach;
            Vector3 d = b + Outward(ub,kb)*reach;
            for (int i = 0; i <= Segments; ++i)
            {
                float t = i / (float)Segments, s = 1-t;
                straight[i] = a*(s*s*s) + 3*c*(s*s*t) + 3*d*(s*t*t) + b*(t*t*t);
                straight[i].y += .020f * Mathf.Sin(Mathf.PI*t);
            }
            float best = float.MaxValue, bend = 0, lift = 0;
            foreach (float offset in Bends)
            {
                float cost = Mathf.Abs(offset), rise = 0;
                for (int i = 2; i < Segments-1 && cost < best; i += 2)
                {
                    float t = i/(float)Segments;
                    Vector3 p = straight[i] + side*(16*t*t*(1-t)*(1-t)*offset);
                    foreach (var u in units.Values)
                    {
                        if (Mathf.Abs(p.x-u.center.x) >= u.clearanceX ||
                            Mathf.Abs(p.z-u.center.z) >= u.clearanceZ) continue;
                        cost += 1;
                        rise = Mathf.Max(rise,u.height+.012f-p.y);
                    }
                }
                if (cost < best) { best = cost; bend = offset; lift = rise; }
                if (best == 0) break;
            }
            for (int i = 0; i <= Segments; ++i)
            {
                float t = i / (float)Segments;
                path[i] = straight[i] + side * (16*t*t*(1-t)*(1-t)*bend);
                if (best >= 1)
                {
                    float wave = Mathf.Sin(Mathf.PI*t);
                    path[i].y += Mathf.Max(.058f*wave,lift*Mathf.Clamp01(3*wave));
                }
            }
            line.SetPositions(path);
        }

        // Project each rendered segment into the plane perpendicular to the
        // pointer ray. This follows the cable bend and does not need colliders.
        internal static bool NearLead(Vector3 origin,Vector3 direction,Vector3 a,Vector3 b,
            ref float bestSquared,ref float bestDepth)
        {
            Vector3 delta = b-a;
            Vector3 flat = delta-direction*Vector3.Dot(direction,delta);
            float square = flat.sqrMagnitude;
            float along = square < 1e-12f ? 0 : Mathf.Clamp01(Vector3.Dot(origin-a,flat)/square);
            Vector3 at = a-origin+along*delta;
            float depth = Vector3.Dot(at,direction);
            if (depth < 0) return false;
            float distance = (at-depth*direction).sqrMagnitude;
            // At a crossing prefer the upper visible lead if both centerlines
            // are within the same small fraction of the rendered width.
            if (distance > bestSquared || (bestSquared-distance < .0000001f && depth >= bestDepth))
                return false;
            bestSquared = distance;
            bestDepth = depth;
            return true;
        }

        public int HitWire(Ray ray)
        {
            if (!root || !root.gameObject.activeInHierarchy) return -1;
            Vector3 origin = root.InverseTransformPoint(ray.origin);
            Vector3 direction = root.InverseTransformDirection(ray.direction).normalized;
            int found = -1;
            float best = .015f * .015f, depth = float.PositiveInfinity;
            for (int i = 0; i < leads.Count; ++i)
            {
                if (!leads[i].enabled) continue;
                int count = leads[i].GetPositions(straight);
                for (int j = 1; j < count; ++j)
                    if (NearLead(origin,direction,straight[j-1],straight[j],ref best,ref depth)) found = i;
            }
            return found;
        }

        public void PreviewWire(int startTerminal,Ray ray)
        {
            if (!root) return;
            Hit(ray,out _,out int end);
            if (end >= 0 && end != startTerminal)
            {
                DrawPreview(startTerminal,Vector3.zero,end);
                return;
            }
            Vector3 start = root.InverseTransformPoint(ray.origin);
            Vector3 direction = root.InverseTransformDirection(ray.direction);
            if (Mathf.Abs(direction.y) < .00001f) { HidePreview(); return; }
            if (!units.TryGetValue(startTerminal/2,out var from)) { HidePreview(); return; }
            float t = (Port(from,startTerminal).y - start.y)/direction.y;
            if (t <= 0) { HidePreview(); return; }
            DrawPreview(startTerminal,start+t*direction,end);
        }

        public void PreviewWire(int startTerminal,Vector3 tableLocalTarget)
        {
            float best = .035f * .035f;
            int end = -1;
            if (!units.TryGetValue(startTerminal/2,out var from)) { HidePreview(); return; }
            tableLocalTarget.y = Port(from,startTerminal).y;
            foreach (var item in units)
            for (int side = 0; side < 2; ++side)
            {
                int key = 2*item.Key + side;
                Vector3 delta = Port(item.Value,key)-tableLocalTarget;
                float square = delta.x*delta.x+delta.z*delta.z;
                if (square < best) { best = square; end = key; }
            }
            DrawPreview(startTerminal,tableLocalTarget,end);
        }

        void DrawPreview(int start,Vector3 cursor,int end)
        {
            if (!root || start < 0 || !units.TryGetValue(start/2,out Unit from)) { HidePreview(); return; }
            if (!preview)
            {
                preview = NewLead("Wire preview");
                preview.shadowCastingMode = ShadowCastingMode.Off;
                destination = Child(root,"Drop target");
                LabArt.SocketHalo(destination,true);
            }
            preview.enabled = true;
            if (end >= 0 && end != start && units.TryGetValue(end/2,out Unit to))
            {
                destination.gameObject.SetActive(true);
                PositionRing(destination,to,end);
                preview.startColor = preview.endColor = new Color32(0,181,150,88);
                Route(preview,from,start,to,end);
                return;
            }
            destination.gameObject.SetActive(false);
            preview.startColor = preview.endColor = new Color32(62,113,219,64);
            cursor.x = Mathf.Clamp(cursor.x,-Circuit.CanvasLimit,Circuit.CanvasLimit);
            cursor.z = Mathf.Clamp(cursor.z,-Circuit.CanvasLimit,Circuit.CanvasLimit);
            var a = Port(from,start);
            float reach = Mathf.Min(.15f,.45f*(cursor-a).magnitude);
            var handle = a+Outward(from,start)*reach;
            for (int i=0; i<=Segments; ++i)
            {
                float t = i/(float)Segments, s = 1-t;
                path[i] = s*s*a+2*s*t*handle+t*t*cursor + Vector3.up*(.09f*s*t);
            }
            preview.SetPositions(path);
        }

        public void HidePreview()
        {
            if (preview) preview.enabled = false;
            if (destination) destination.gameObject.SetActive(false);
        }

        // Analytical hit volumes keep electrical editing out of the mechanics scene.
        public bool Hit(Ray ray,out int deviceId,out int terminal)
        {
            deviceId = 0;
            terminal = -1;
            if (!root || !root.gameObject.activeInHierarchy) return false;
            float nearest = float.PositiveInfinity;
            foreach (var pair in units)
            {
                Transform t = pair.Value.root;
                // Scale both the ray and its hit distance. InverseTransformDirection
                // ignores scale and misses stretched terminals at oblique angles.
                var direction = t.InverseTransformVector(ray.direction);
                float toWorld = 1f/direction.magnitude;
                var local = new Ray(t.InverseTransformPoint(ray.origin),direction.normalized);
                var slab = new Bounds(new Vector3(0,.013f,0),new Vector3(.27f,.026f,.15f));
                float top = pair.Value.height/pair.Value.size.y;
                var raised = new Bounds(new Vector3(0,(top+.014f)*.5f,0),new Vector3(.145f,top-.014f,.125f));
                if (slab.IntersectRay(local,out var dist) && dist*toWorld < nearest)
                {
                    nearest = dist*toWorld; deviceId = pair.Key; terminal = -1;
                }
                if (raised.IntersectRay(local,out dist) && dist*toWorld < nearest)
                {
                    nearest = dist*toWorld; deviceId = pair.Key; terminal = -1;
                }
                for (int j = 0; j < 2; ++j)
                {
                    var socketBounds = new Bounds(new Vector3(j == 0 ? -.105f : .105f,.042f,-.010f),
                        new Vector3(.068f,.050f,.092f));
                    if (!socketBounds.IntersectRay(local,out dist) || dist*toWorld >= nearest) continue;
                    nearest = dist*toWorld; deviceId = pair.Key; terminal = 2*deviceId+j;
                }
            }
            return deviceId != 0;
        }
    }

    public static partial class LabArt
    {
        internal static Material CircuitMaterial => Paint;
        static readonly Finish Copper = new Finish(0xEA8B42,.47f,.32f);
        static readonly Finish Screen = new Finish(0x0B1E31,.15f);
        static readonly Finish Lit = new Finish(0xC0FFE3,.24f,0,155);
        static readonly Finish Sunlit = new Finish(0xFFE79B,.25f,0,176);

        internal static void CircuitSelection(Transform root,Transform pending)
        {
            var selected = new Builder();
            var active = new Finish(0x235DEB,.27f,0,160);
            foreach (int s in Sides)
            foreach (int t in Sides)
            {
                Vector3 p = V(.143f*s,.003f,.083f*t);
                selected.Bar(p,p-X*(.048f*s),.007f,active);
                selected.Bar(p,p-Z*(.037f*t),.007f,active);
            }
            selected.Bake(root,"Corner guides",cast:false);
            SocketHalo(pending,false);
        }

        internal static void SocketHalo(Transform pending,bool destination)
        {
            var marker = new Builder();
            for (int i=0; i<32; ++i)
            {
                float a = i * Mathf.PI / 16, z = (i+1)*Mathf.PI/16;
                var m = V(Mathf.Cos(a),0,Mathf.Sin(a));
                var n = V(Mathf.Cos(z),0,Mathf.Sin(z));
                marker.Line(.030f*m,.030f*n,.009f,Y,Dark);
                marker.Line(.030f*m+.0004f*Y,.030f*n+.0004f*Y,.006f,Y,new Finish(destination ? Mint : Amber,.25f,0,150));
            }
            marker.Bake(pending,"Connection ring",cast:false);
        }

        internal static void DeviceMount(Transform root,DeviceKind kind)
        {
            var b = new Builder();
            b.Box(.008f*Y,V(.27f,.016f,.15f),Navy,.019f,.004f);
            b.Box(.017f*Y,V(.266f,.009f,.146f),0xECF3F7,.017f,.003f);
            foreach (int side in Sides)
            {
                var at = X * (.105f * side);
                int color = side < 0 ? 0xE83045 : 0x152339;
                b.Disk(at + .024f*Y,.026f,.005f,Nickel,.001f,24);
                b.Disk(at + .036f*Y,.022f,.020f,color,.002f,28);
                b.Disk(at + .046f*Y,.015f,.004f,Steel,.0009f,24);
                b.Disk(at + .048f*Y,.0095f,.003f,color,.0008f,20);
                b.Dot(at + .0497f*Y,Y,.0055f,Dark,16);
                b.Label(side < 0 ? "+" : "-", at + V(0,.0219f,-.046f),X,Z,.024f,color);
                foreach (int edge in Sides)
                {
                    Vector3 screw = V(side*.120f,.022f,.056f*edge);
                    b.Dot(screw,Y,.0044f,Nickel,12);
                    b.Line(screw + V(-.002f,.0003f,-.002f),screw + V(.002f,.0003f,.002f),.0012f,Y,Navy);
                }
            }
            if (kind == DeviceKind.Ammeter || kind == DeviceKind.Voltmeter)
            {
                int bezel = kind == DeviceKind.Ammeter ? Mint : Amber;
                b.Disk(.033f*Y,.069f,.023f,Navy,.003f,40);
                b.Disk(.045f*Y,.066f,.006f,bezel,.0015f,40);
                b.Disk(.048f*Y,.0605f,.004f,Screen,.001f,40);
            }
            else
                b.Box(V(0,.0225f,-.047f),V(.135f,.004f,.034f),Navy,.007f,.001f);
            b.Bake(root,"Connection panel");
        }

        internal static void DeviceFace(Transform root,Device p,bool fault)
        {
            var b = new Builder();
            string readout = "";
            Finish ink = Lit;
            switch (p.kind)
            {
                case DeviceKind.Ammeter:
                case DeviceKind.Voltmeter:
                    bool amps = p.kind == DeviceKind.Ammeter;
                    double value = amps ? p.current : p.voltage;
                    bool milli = Math.Abs(value)>0 && Math.Abs(value)<.01;
                    if (milli) value*=1000;
                    if (Math.Abs(value) < (amps ? .0005 : .005)) value = 0;
                    string digits = fault || p.floating || double.IsNaN(value) || double.IsInfinity(value) ?
                        "--" : value.ToString(amps ? "0.000" : "0.00",CultureInfo.InvariantCulture);
                    var lit = amps ? Lit : Sunlit;
                    b.Label((milli ? "m" : "")+(amps ? "A" : "V"),V(0,.0505f,.026f),X,Z,.024f,lit);
                    b.Label(digits,V(0,.0505f,-.012f),X,Z,Mathf.Min(.028f,.130f/digits.Length),lit);
                    break;
                case DeviceKind.Battery:
                    b.Box(V(0,.032f,.015f),V(.125f,.021f,.056f),0x47617A,.008f,.002f);
                    foreach (int side in Sides)
                        b.Taper(V(.095f*side,.035f,0),V(.066f*side,.052f,.015f),.004f,.004f,Steel,12);
                    Cell(b,-.061f,-.027f,.032f,Copper);
                    Cell(b,-.027f,.067f,.032f,Navy);
                    Cell(b,-.027f,-.020f,.0325f,Mint);
                    Cell(b,-.069f,-.061f,.017f,Steel);
                    Cell(b,.067f,.070f,.030f,Nickel);
                    b.Label("+",V(-.044f,.0844f,.015f),X,Z,.019f,White);
                    b.Label("-",V(.047f,.0844f,.015f),X,Z,.019f,White);
                    readout = p.value.ToString("0.##",CultureInfo.InvariantCulture) + " V";
                    break;
                case DeviceKind.Resistor:
                    Resistor(b,p.value);
                    readout = p.value.ToString("0.##",CultureInfo.InvariantCulture) + " Ω";
                    break;
                case DeviceKind.Rheostat:
                    Rheostat(b,p.value);
                    readout = p.value.ToString("0.##",CultureInfo.InvariantCulture) + " Ω";
                    break;
                case DeviceKind.Switch:
                    Switch(b,p.closed);
                    readout = p.closed ? "ON" : "OFF";
                    if (!p.closed) ink = new Finish(0xFF9785,.2f,0,110);
                    break;
                case DeviceKind.Capacitor:
                case DeviceKind.Inductor:
                case DeviceKind.Diode:
                case DeviceKind.LED:
                case DeviceKind.Fuse:
                case DeviceKind.Thermistor:
                case DeviceKind.LDR:
                    LabComponent(b,p);
                    readout = p.tripped ? "OFF" : p.kind == DeviceKind.Diode ? "0.7 V" :
                        p.kind == DeviceKind.LED ? "LED" : p.ShortValue;
                    if(p.tripped) ink = new Finish(0xFF9785,.2f,0,110);
                    break;
                case DeviceKind.Lamp:
                    float power = fault || p.floating || double.IsNaN(p.power) ? 0 : Mathf.Max(0,(float)p.power);
                    Lamp(b,power);
                    readout = power.ToString("0.00",CultureInfo.InvariantCulture) + " W";
                    ink = Sunlit;
                    break;
            }
            if (readout.Length > 0) b.Label(readout,V(0,.0249f,-.047f),X,Z,
                Mathf.Min(.019f,.144f/readout.Length),ink);
            b.Bake(root,"Display and controls");
        }

        static void LabComponent(Builder b, Device p)
        {
            var at=V(0,.046f,.012f);
            foreach(int s in Sides)
                b.Taper(V(.095f*s,.036f,0),at+.018f*s*X,.003f,.003f,Nickel,12);
            switch (p.kind)
            {
                case DeviceKind.Capacitor:
                    b.Disk(at+.006f*Y,.031f,.056f,0x244F9B,.003f,32);
                    b.Disk(at+.035f*Y,.028f,.004f,Steel,.001f,32);
                    foreach(int s in Sides)
                        b.Line(at+V(-.015f,.0373f,s*.015f),at+V(.015f,.0373f,-s*.015f),.002f,Y,Slate);
                    break;
                case DeviceKind.Inductor:
                    b.Taper(at-.058f*X,at+.058f*X,.013f,.013f,Slate,20);
                    foreach(int s in Sides) b.Dot(at+.058f*s*X,s*X,.013f,Steel,20);
                    // A continuous copper winding around the ferrite core.
                    Vector3 Wire(float f)
                    {
                        float t=16*Mathf.PI*f;
                        return at+V((f-.5f)*.088f,.017f*Mathf.Cos(t),.017f*Mathf.Sin(t));
                    }
                    for(int j=0;j<128;++j) b.Taper(Wire(j/128f),Wire((j+1)/128f),.0036f,.0036f,Copper,8);
                    break;
                case DeviceKind.Diode:
                    b.Taper(at-.041f*X,at+.041f*X,.016f,.016f,Rubber,20);
                    foreach(int s in Sides) b.Dot(at+.041f*s*X,s*X,.016f,Navy,20);
                    b.Taper(at+.021f*X,at+.032f*X,.0165f,.0165f,White,20);
                    break;
                case DeviceKind.LED:
                    float level=Mathf.Sqrt(Mathf.Clamp01((float)p.current/.015f));
                    var red=new Finish(level>0?0xFF332A:0x8E2131,.6f,0,(byte)(level*232));
                    b.Disk(at-.009f*Y,.029f,.009f,Dark,.002f);
                    b.Disk(at+.002f*Y,.024f,.021f,red,.002f);
                    for(int j=0;j<8;j++)
                    {
                        float a=Mathf.PI*j/16,z=Mathf.PI*(j+1)/16;
                        b.Taper(at+(.012f+.024f*Mathf.Sin(a))*Y,at+(.012f+.024f*Mathf.Sin(z))*Y,
                            .024f*Mathf.Cos(a),j==7?.001f:.024f*Mathf.Cos(z),red,24);
                    }
                    break;
                case DeviceKind.Fuse:
                    foreach(int s in Sides)
                    {
                        b.Taper(at+.033f*s*X,at+.054f*s*X,.018f,.018f,Steel,20);
                        b.Dot(at+.054f*s*X,s*X,.018f,Nickel,20);
                        b.Taper(at+.033f*s*X,at+(p.tripped?.010f:0)*s*X,.003f,.003f,p.tripped?Red:Copper,12);
                    }
                    foreach(int s in Sides) b.Bar(at+V(-.034f,0,s*.014f),at+V(.034f,0,s*.014f),.004f,0x7CC6D9);
                    break;
                case DeviceKind.Thermistor:
                    var temperature=new Finish(Color.Lerp(new Color32(31,112,210,255),
                        new Color32(232,83,44,255),p.value/100),.44f);
                    b.Disk(at,.031f,.013f,temperature,.003f,32);
                    b.Line(at+V(-.012f,.007f,.012f),at+V(.013f,.007f,.012f),.004f,Y,White);
                    b.Line(at+V(0,.007f,.012f),at+V(0,.007f,-.013f),.004f,Y,White);
                    break;
                case DeviceKind.LDR:
                    b.Disk(at,.033f,.012f,Navy,.002f,32);
                    b.Disk(at+.007f*Y,.030f,.004f,0xF7C875,.0008f,32);
                    for(int j=0;j<5;j++)
                    {
                        float dx=(j-2)*.008f;
                        b.Line(at+V(dx,.0094f,-.017f),at+V(dx,.0094f,.017f),.004f,Y,0x9D4138);
                        float z=j%2==0?.017f:-.017f;
                        if(j<4)b.Line(at+V(dx-.002f,.0094f,z),at+V(dx+.010f,.0094f,z),.004f,Y,0x9D4138);
                    }
                    break;
            }
        }

        static void Cell(Builder b,float x1,float x2,float radius,Finish paint)
        {
            var start = V(x1,.052f,.015f);
            var end = V(x2,.052f,.015f);
            b.Taper(start,end,radius,radius,paint,28);
            b.Dot(start,-X,radius,paint,28);
            b.Dot(end,X,radius,paint,28);
        }

        static readonly int[] Codes = {
            0x171B23,0x844728,0xE33B37,0xF78428,0xF2CA23,
            0x13965F,0x3269D8,0x9149BD,0x919DA7,0xEEEEEF
        };
        static void Resistor(Builder b,float ohms)
        {
            var y = V(0,.043f,.013f);
            b.Taper(y-.095f*X,y+.095f*X,.0035f,.0035f,Nickel,12);
            b.Taper(y-.054f*X,y+.054f*X,.020f,.020f,0xE9C595);
            foreach (int s in Sides)
            {
                var e = s*X;
                b.Taper(y+.042f*e,y+.056f*e,.024f,.024f,0xE9C595);
                b.Taper(y+.056f*e,y+.061f*e,.024f,.016f,0xCC9D66);
                b.Dot(y+.061f*e,e,.016f,0xE9C595,24);
            }
            // Three significant digits and multiplier, followed by the tolerance band.
            int power = Mathf.FloorToInt(Mathf.Log10(Mathf.Max(1,ohms))) - 2;
            int n = Mathf.RoundToInt(ohms / Mathf.Pow(10,power));
            if (n >= 1000) { n = 100; power++; }
            int multiplier = power < 0 ? (power == -1 ? 0xD5A838 : 0xB5BEC7) : Codes[Mathf.Min(power,9)];
            for (int j = 0; j < 5; ++j)
            {
                int color = j == 0 ? Codes[n/100] : j == 1 ? Codes[(n/10)%10] : j == 2 ?
                    Codes[n%10] : j == 3 ? multiplier : Codes[1];
                var at = y + (j == 4 ? .035f : -.036f + .0145f*j)*X;
                b.Taper(at-.0037f*X,at+.0037f*X,.0206f,.0206f,color);
            }
        }

        static void Rheostat(Builder b,float value)
        {
            Vector3 origin = .019f*Z;
            b.Disk(origin+.026f*Y,.048f,.009f,Nickel,.0015f,36);
            b.Disk(origin+.044f*Y,.039f,.034f,Dark,.003f,32);
            b.Disk(origin+.061f*Y,.0315f,.003f,Slate,.0008f,32);
            for (int j=0; j<=14; ++j)
            {
                float a = Mathf.Lerp(-2.28f,2.28f,j/14f);
                Vector3 d = V(Mathf.Sin(a),0,Mathf.Cos(a));
                b.Line(origin+.031f*Y+.041f*d,origin+.031f*Y+.046f*d,.003f,Y,Navy);
            }
            float t = Mathf.Lerp(-2.28f,2.28f,Mathf.InverseLerp(1,500,value));
            var at = origin+.063f*Y;
            b.Line(at,at+.030f*V(Mathf.Sin(t),0,Mathf.Cos(t)),.006f,Y,Amber);
            b.Dot(at+.0004f*Y,Y,.006f,Steel);
        }

        static void Switch(Builder b,bool closed)
        {
            foreach (int s in Sides)
            {
                var pin = V(.047f*s,.034f,.014f);
                b.Taper(pin,V(s*.095f,.034f,0),.0035f,.0035f,Copper,12);
                b.Disk(pin,.013f,.026f,Copper,.001f,20);
                b.Dot(pin+.0134f*Y,Y,.008f,Steel);
            }
            Vector3 start = V(-.047f,.051f,.014f);
            Vector3 end = closed ? V(.048f,.051f,.014f) : V(.020f,.090f,.014f);
            b.Beam(start,end,.009f,.019f,Nickel);
            b.Box(end+.007f*Y,V(.027f,.018f,.038f),closed ? Mint : Red,.004f,.002f);
            b.Dot(start+.005f*Y,Y,.005f,Navy);
        }

        static void Lamp(Builder b,float power)
        {
            var at = .015f*Z;
            b.Disk(at+.028f*Y,.041f,.013f,Nickel,.002f,28);
            b.Disk(at+.039f*Y,.026f,.017f,Dark,.002f,28);
            b.Disk(at+.048f*Y,.022f,.006f,Copper,.001f,28);
            float level = Mathf.Sqrt(Mathf.Clamp01(power/.65f));
            Color glow = Color.Lerp(new Color32(143,165,180,255),new Color32(255,189,46,255),level);
            var color = (Color32)glow;
            Finish glass = new Finish((color.r<<16)|(color.g<<8)|color.b,.48f,.02f,(byte)(level*220));
            Vector3 c = at+.080f*Y;
            for (int j=-5; j<8; ++j)
            {
                float a = j*Mathf.PI/16, edge = (j+1)*Mathf.PI/16;
                float r0 = .038f*Mathf.Cos(a);
                float r1 = j == 7 ? .001f : .038f*Mathf.Cos(edge);
                b.Taper(c+.038f*Mathf.Sin(a)*Y,c+.038f*Mathf.Sin(edge)*Y,r0,r1,glass,24);
            }
            b.Dot(c+.038f*Y,Y,.001f,glass);
        }
    }
}
