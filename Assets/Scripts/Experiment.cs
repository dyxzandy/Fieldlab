using System;
using System.Collections.Generic;
using UnityEngine;

namespace Fieldlab
{
    // Keep the first five numeric IDs stable for previously saved classroom designs.
    public enum Kind
    {
        Cart, Block, Mass, Ramp, Mat, Ball, Marble, Cylinder,
        Puck, Domino, Plank, Crate, Wheel, Cone, Hoop, Beam,
        Platform, Wall, Bumper, Post, Steps, Wedge, Trampoline, Conveyor,
        Ice, Sand, Anchor, Spring, Rope, Rod, Hinge, Gate
    }

    [Serializable]
    public sealed class Part
    {
        public int id, yaw, locks, a, b;
        public Kind kind;
        public float x, z, mass, angle = 18, length, width, height, mu, speed, force;
        public float tilt, roll, lift, scale = 1;
        public float upSpeed, sideSpeed, upForce, sideForce, spinX, spinY, spinZ;
        public float gravityScale = 1, drag, bounce = -1;
        public float stiffness = 18, damping = .6f;
        public bool locked, free;

        // A mounted load remembers its host across a save, including on steep slopes.
        public int mount;
        [NonSerialized] public float y, pitch, payload, gateSpeed, gateTime;
        [NonSerialized] public int support, gateCount;
        [NonSerialized] internal float along, across;
        [NonSerialized] internal int heading;

        readonly struct Spec
        {
            public readonly float length, width, height, mass;
            public Spec(float l, float w, float h, float kg = 0)
            {
                length = l; width = w; height = h; mass = kg;
            }
        }

        // Dimensions along local X, Z, Y in metres, followed by mass in kg.
        static readonly Spec[] Catalog = {
            new Spec(.16f,.105f,.078f,.5f),    // Cart
            new Spec(.105f,.095f,.09f,.4f),   // Block
            new Spec(.075f,.075f,.075f,.5f),  // Mass
            new Spec(.54f,.225f,0),           // Ramp
            new Spec(.46f,.235f,.003f),       // Mat
            new Spec(.10f,.10f,.10f,.20f),    // Ball
            new Spec(.052f,.052f,.052f,.17f), // Marble
            new Spec(.08f,.08f,.14f,.60f),    // Cylinder
            new Spec(.10f,.10f,.032f,.24f),   // Puck
            new Spec(.025f,.063f,.135f,.10f), // Domino
            new Spec(.34f,.10f,.026f,.45f),   // Plank
            new Spec(.14f,.14f,.14f,.75f),    // Crate
            new Spec(.145f,.046f,.145f,.42f), // Wheel
            new Spec(.10f,.10f,.145f,.24f),   // Cone
            new Spec(.185f,.033f,.185f,.25f), // Hoop
            new Spec(.50f,.085f,.04f,.55f),   // Beam
            new Spec(.40f,.24f,.07f),         // Platform
            new Spec(.32f,.04f,.15f),         // Wall
            new Spec(.25f,.047f,.073f),       // Bumper
            new Spec(.065f,.065f,.24f),       // Post
            new Spec(.45f,.225f,.18f),        // Steps
            new Spec(.22f,.18f,.10f),         // Wedge
            new Spec(.28f,.24f,.038f),        // Trampoline
            new Spec(.48f,.235f,.033f),       // Conveyor
            new Spec(.46f,.235f,.004f),       // Ice
            new Spec(.46f,.235f,.007f),       // Sand
            new Spec(.07f,.07f,.09f),         // Anchor
            default, default, default, default, // Spring, Rope, Rod, Hinge
            new Spec(.055f,.26f,.23f)         // Gate
        };

        public bool Moving => kind <= Kind.Mass || (kind >= Kind.Ball && kind <= Kind.Beam);
        public bool Link => kind >= Kind.Spring && kind <= Kind.Hinge;
        public bool Stretch => kind == Kind.Ramp || kind == Kind.Mat ||
            (kind >= Kind.Platform && kind <= Kind.Sand && kind != Kind.Post);
        internal bool Coating => kind == Kind.Ice || kind == Kind.Mat || kind == Kind.Sand;
        internal bool Surface => Coating || kind == Kind.Ramp || kind == Kind.Platform ||
            kind == Kind.Conveyor || kind == Kind.Trampoline;
        // Saved dimensions are local metres, before applying the uniform scale.
        // JsonUtility supplies zero for newly added fields on older designs.
        internal bool RoundBase => kind == Kind.Ball || kind == Kind.Marble || kind == Kind.Mass ||
            kind == Kind.Cylinder || kind == Kind.Puck || kind == Kind.Cone || kind == Kind.Post || kind == Kind.Anchor;
        internal bool RoundSide => kind == Kind.Ball || kind == Kind.Marble || kind == Kind.Wheel || kind == Kind.Hoop;
        internal float MinLength => Stretch ? .15f : Catalog[(int)kind].length * .5f;
        internal float MaxLength => Stretch ? 1.5f : Catalog[(int)kind].length * 3;
        internal float BaseWidth => Catalog[(int)kind].width;
        internal float BaseHeight => Catalog[(int)kind].height;
        public float Length => length;
        public float Width => RoundBase ? length : width;
        public float Height => kind == Kind.Ramp ? Length * Mathf.Tan(angle * Mathf.Deg2Rad) : RoundSide ? length : height;

        // Keep the four wheels circular and within the chassis footprint, even
        // if a cart is stretched on only one axis. The art and contacts share
        // this geometry so neither the tyres nor the deck floats off the floor.
        internal float WheelRadius
        {
            get
            {
                float sy = Height / .078f;
                float desired = .022f * Mathf.Pow((Length / .16f) * sy * sy, 1f/3f);
                return Mathf.Min(desired, Mathf.Min(.184f * Length, .331f * Height));
            }
        }
        internal float TyreWidth => Mathf.Min(.167f * Width, .716f * WheelRadius);
        internal float Track => (Width - TyreWidth) * .5f;
        internal float AxleOffset => Length * .5f - Mathf.Clamp(1.12f * WheelRadius + .04f * Length,
            .12f * Length, .24f * Length);
        internal float ChassisBottom => 2.047f * WheelRadius;
        internal float ChassisBalance => ChassisBottom + (Height - ChassisBottom) * .405f;

        // The same five members define the solid frame, the visible equipment
        // and the design-time clearance check. The light paths are empty space.
        internal readonly struct GateFrame
        {
            internal const int Members = 5, Beams = 5;
            internal readonly float depth, span, height, gauge;
            internal float Foot => .011f * gauge;
            internal float Clearance => span - 2f * Foot;
            internal float Opening => height - .018f * gauge;
            internal GateFrame(Part p, float factor = 1)
            {
                depth = p.Length * factor;
                span = p.Width * factor;
                height = p.Height * factor;
                gauge = Mathf.Sqrt(Mathf.Min(p.Length / .055f, Mathf.Min(p.Width / .26f, p.Height / .23f))) * factor;
            }
            internal float Beam(int index) => height * (index == 0 ? .07f : index == 1 ? .22f :
                index == 2 ? .42f : index == 3 ? .62f : .82f);
            internal void Member(int i, out Vector3 position, out Vector3 size)
            {
                float z = ((i & 1) == 0 ? -.5f : .5f) * (span - Foot);
                if (i < 2)
                {
                    size = new Vector3(depth, Foot, Foot);
                    position = new Vector3(0, Foot * .5f, z);
                }
                else if (i < 4)
                {
                    size = new Vector3(depth * .65f, Opening - Foot, .009f * gauge);
                    position = new Vector3(0, (Opening + Foot) * .5f, z);
                }
                else
                {
                    size = new Vector3(depth, height - Opening, span);
                    position = new Vector3(0, (Opening + height) * .5f, 0);
                }
            }
        }

        internal readonly struct PlatformFrame
        {
            internal const int Members = 9;
            readonly float length, width, height, scale, deck, foot;

            internal PlatformFrame(Part p, float factor = 1)
            {
                scale = factor;
                length = p.Length * scale; width = p.Width * scale; height = p.Height * scale;
                deck = Mathf.Min(.026f * scale,.46f * height);
                foot = Mathf.Min(.008f * scale,.19f * height);
            }

            internal Kind Member(int i, out Vector3 at, out Vector3 size)
            {
                if (i == 0)
                {
                    at = Vector3.up * (height - .5f * deck);
                    size = new Vector3(length,deck,width);
                    return Kind.Block;
                }
                float x = ((i-1) & 1) == 0 ? -1 : 1;
                float z = ((i-1) & 2) == 0 ? -1 : 1;
                float h = i <= 4 ? height - deck - foot : foot;
                float d = (i <= 4 ? .024f : .032f) * scale;
                at = new Vector3(x * (length * .5f - .024f * scale),
                    h * .5f + (i <= 4 ? foot : 0),z * (width * .5f - .023f * scale));
                size = new Vector3(d,h,d);
                return Kind.Cylinder;
            }
        }

        internal void ResetSize()
        {
            scale = 1;
            length = Catalog[(int)kind].length;
            width = BaseWidth;
            height = kind == Kind.Ramp ? Height : BaseHeight;
        }
        public Vector3 Position => new Vector3(x, y, z);
        public Quaternion Rotation => Quaternion.Euler(0, yaw, 0) * Quaternion.Euler(0, 0, pitch) * Quaternion.Euler(roll, 0, 0);
        public Vector3 Center => Position + Rotation * (Vector3.up * (Height * scale * .5f));
        public float SizeX => 2 * new Shape(this).Radius(Vector3.right);
        public float SizeZ => 2 * new Shape(this).Radius(Vector3.forward);
        public string Title => Name(kind) + " " + id.ToString("00");
        public static string Name(Kind k) => k == Kind.Mat ? "Friction mat" : k.ToString();
        public Part Copy() => (Part)MemberwiseClone();

        public Part(Kind kind, int id, float x, float z)
        {
            this.kind = kind; this.id = id; this.x = x; this.z = z;
            mass = Catalog[(int)kind].mass;
            ResetSize();
            mu = kind == Kind.Mat ? .36f : kind == Kind.Ice ? .015f :
                kind == Kind.Sand ? .72f : kind == Kind.Conveyor ? .6f :
                kind >= Kind.Platform && kind <= Kind.Anchor ? .3f : .18f;
            speed = kind == Kind.Conveyor ? .6f : 0;
            bounce = kind == Kind.Ball ? .82f : kind == Kind.Bumper ? .94f :
                kind == Kind.Trampoline ? .96f : Moving ? -1 : 0;
        }

        internal void Normalize()
        {
            if (scale <= 0)
            {
                // JsonUtility supplies zeroes for fields absent from the original format.
                scale = gravityScale = 1;
                bounce = Moving ? -1 : 0;
            }
            yaw = (yaw % 360 + 360) % 360;
            scale = Link ? 1 : Mathf.Clamp(scale, .25f, 3f);
            gravityScale = Mathf.Clamp(gravityScale, 0, 2);
            if (Moving) mass = Mathf.Max(.001f, mass);
            if (!Link)
            {
                if (kind == Kind.Ramp) angle = Mathf.Clamp(angle, 0, 80);
                length = length > 0 ? Mathf.Clamp(length, MinLength, MaxLength) : Catalog[(int)kind].length;
                width = RoundBase ? length : width > 0 ? Mathf.Clamp(width, .5f * BaseWidth, 3 * BaseWidth) : BaseWidth;
                height = kind == Kind.Ramp || RoundSide ? Height :
                    height > 0 ? Mathf.Clamp(height, .5f * BaseHeight, 3 * BaseHeight) : BaseHeight;
            }
        }

        internal void ClampToCanvas(bool rails)
        {
            if (Link) return;
            x = Mathf.Clamp(x,-Experiment.CanvasLimit,Experiment.CanvasLimit);
            z = Mathf.Clamp(z,-Experiment.CanvasLimit,Experiment.CanvasLimit);
            lift = Mathf.Clamp(lift,0,Experiment.MaxLift);
            if (!rails || free) return;
            var box = new Shape(this);
            float rx = Mathf.Max(0, .798f - box.Radius(Vector3.right));
            float rz = Mathf.Max(0, .428f - box.Radius(Vector3.forward));
            x += Mathf.Clamp(box.center.x, -rx, rx) - box.center.x;
            z += Mathf.Clamp(box.center.z, -rz, rz) - box.center.z;
        }

        internal Vector3 ToLocal(Vector3 point) => Quaternion.Inverse(Quaternion.Euler(0, yaw, 0)) * (point - Position);
        public bool Contains(Part p)
        {
            Vector3 local = ToLocal(p.Position);
            return Mathf.Abs(local.x) <= Length * scale / 2 + .00001f &&
                Mathf.Abs(local.z) <= Width * scale / 2 + .00001f;
        }

        // Contact distances along any world axis, accounting for rotations in
        // all three planes. Cylinders and balls need their true radii to seat
        // correctly as they tilt. Remaining shapes use enclosing boxes.
        internal readonly struct Shape
        {
            internal readonly Vector3 center, u, v, w;
            readonly float hx, hy, hz;
            readonly Kind kind;
            readonly Part assembly;

            internal Shape(Part p)
            {
                var q = p.Rotation;
                kind = p.kind;
                assembly = kind == Kind.Gate || kind == Kind.Platform ? p : null;
                u = q * Vector3.right; v = q * Vector3.up; w = q * Vector3.forward;
                hx = p.Length * p.scale * .5f;
                hy = p.Height * p.scale * .5f;
                hz = p.Width * p.scale * .5f;
                center = p.Position + v * hy;
            }

            Shape(Shape parent, Vector3 at, Vector3 size, Kind type = Kind.Block)
            {
                kind = type; assembly = null;
                u = parent.u; v = parent.v; w = parent.w;
                hx = size.x * .5f; hy = size.y * .5f; hz = size.z * .5f;
                center = parent.center + u * at.x + v * (at.y - parent.hy) + w * at.z;
            }

            Shape(Shape stairs, int index)
            {
                // Match the four individual box colliders on the staircase.
                kind = Kind.Block; assembly = null;
                u = stairs.u; v = stairs.v; w = stairs.w;
                hx = stairs.hx * .25f; hy = stairs.hy * (4-index) * .25f; hz = stairs.hz;
                center = stairs.center + u * ((2*index-3)*hx) + v * (hy-stairs.hy);
            }
            bool Sphere => kind == Kind.Ball || kind == Kind.Marble;
            bool Drum => kind == Kind.Cylinder || kind == Kind.Puck || kind == Kind.Post ||
                kind == Kind.Mass || kind == Kind.Cone;
            internal float Radius(Vector3 unit)
            {
                if (Sphere) return hx;
                float x = Vector3.Dot(unit, u), y = Vector3.Dot(unit, v), z = Vector3.Dot(unit, w);
                if (kind == Kind.Wheel || kind == Kind.Hoop)
                    return hx * Mathf.Sqrt(x*x + y*y) + hz * Mathf.Abs(z);
                if (Drum)
                    return hx * Mathf.Sqrt(x*x + z*z) + hy * Mathf.Abs(y);
                return Mathf.Abs(x)*hx + Mathf.Abs(y)*hy + Mathf.Abs(z)*hz;
            }

            bool Separated(Shape other, Vector3 axis)
            {
                if (axis.sqrMagnitude < .000001f) return false;
                var n = axis.normalized;
                return Mathf.Abs(Vector3.Dot(n, other.center - center)) >= Radius(n) + other.Radius(n) - .0005f;
            }

            // Nearest point on an oriented box, for ball versus corner tests.
            Vector3 Closest(Vector3 point)
            {
                var d = point - center;
                return center + u * Mathf.Clamp(Vector3.Dot(d,u),-hx,hx)
                    + v * Mathf.Clamp(Vector3.Dot(d,v),-hy,hy)
                    + w * Mathf.Clamp(Vector3.Dot(d,w),-hz,hz);
            }

            internal bool Overlaps(Shape q)
            {
                if (kind == Kind.Gate)
                {
                    var frame = new GateFrame(assembly,assembly.scale);
                    for (int i = 0; i < GateFrame.Members; ++i)
                    {
                        frame.Member(i, out var at, out var size);
                        if (new Shape(this,at,size).Overlaps(q)) return true;
                    }
                    return false;
                }
                if (q.kind == Kind.Gate) return q.Overlaps(this);
                if (kind == Kind.Platform)
                {
                    var platform = new PlatformFrame(assembly,assembly.scale);
                    for (int i = 0; i < PlatformFrame.Members; ++i)
                    {
                        Kind type = platform.Member(i,out var at,out var size);
                        if (new Shape(this,at,size,type).Overlaps(q)) return true;
                    }
                    return false;
                }
                if (q.kind == Kind.Platform) return q.Overlaps(this);
                if (kind == Kind.Steps)
                {
                    for (int i = 0; i < 4; i++)
                        if (new Shape(this,i).Overlaps(q)) return true;
                    return false;
                }
                if (q.kind == Kind.Steps) return q.Overlaps(this);
                if (kind == Kind.Hoop && ThroughRing(q)) return false;
                if (q.kind == Kind.Hoop && q.ThroughRing(this)) return false;
                if (Sphere && q.Sphere)
                    return Vector3.Distance(center, q.center) < hx + q.hx - .0005f;
                if (Drum || q.Drum)
                {
                    var axis = Drum ? v : q.v;
                    var d = q.center - center;
                    if (Separated(q,d - axis * Vector3.Dot(d,axis))) return false;
                }
                if (Sphere && Vector3.Distance(center, q.Closest(center)) >= hx - .0005f) return false;
                if (q.Sphere && Vector3.Distance(q.center, Closest(q.center)) >= q.hx - .0005f) return false;
                if (Separated(q,u) || Separated(q,v) || Separated(q,w) ||
                    Separated(q,q.u) || Separated(q,q.v) || Separated(q,q.w)) return false;
                // Check the nine edge-edge axes as well as the six face normals.
                return !Separated(q, Vector3.Cross(u,q.u)) && !Separated(q, Vector3.Cross(u,q.v))
                    && !Separated(q, Vector3.Cross(u,q.w)) && !Separated(q, Vector3.Cross(v,q.u))
                    && !Separated(q, Vector3.Cross(v,q.v)) && !Separated(q, Vector3.Cross(v,q.w))
                    && !Separated(q, Vector3.Cross(w,q.u)) && !Separated(q, Vector3.Cross(w,q.v))
                    && !Separated(q, Vector3.Cross(w,q.w));
            }

            bool ThroughRing(Shape body)
            {
                // The hoop collider has a 12 mm band at unit scale.
                var offset = body.center - center;
                float x = Mathf.Abs(Vector3.Dot(offset, u));
                float y = Mathf.Abs(Vector3.Dot(offset, v));
                float inner = hx * (.0805f / .0925f);
                if (body.Sphere) return Mathf.Sqrt(x*x + y*y) + body.hx <= inner;
                x += body.Radius(u); y += body.Radius(v);
                return x*x + y*y <= inner*inner;
            }
        }
    }

    [Serializable]
    public sealed class Experiment
    {
        public const int Limit = 80;
        public List<Part> parts = new List<Part>();
        public float gravity = 9.81f, gravityX, gravityZ, friction = .18f, bounce = .35f;
        // Original saved tables with rails keep their fixed footprint.
        public bool rails;
        public const float CanvasLimit = 10000f;
        public const float MaxLift = 20f;
        public int lesson, schemaVersion = 2;

        // Keep save IDs stable. Only these ordered IDs appear as experiments.
        public static readonly int[] CoreLessons = { 13, 14, 3, 1, 15, 17, 2, 18, 16, 11, 7, 8 };
        public static readonly string[] Names = {
            "Ramp run",
            "Kinetic friction",
            "1D collisions",
            "Newton’s second law",
            "Blank table",
            "Domino wave",
            "Bounce test",
            "Spring oscillations",
            "Simple pendulum",
            "Seesaw",
            "Conveyor line",
            "Rolling motion",
            "Chain reaction",
            "Free fall",
            "Projectile motion",
            "Energy on a ramp",
            "Torque balance",
            "Impulse and momentum",
            "2D collisions"
        };
        public static readonly string[] Questions = {
            "How does ramp angle affect speed at impact?",
            "How does friction change stopping distance?",
            "How much momentum transfers between carts?",
            "How does mass affect acceleration at a fixed force?",
            "Choose equipment and build your own experiment.",
            "How does the spacing affect the wave?",
            "How does restitution affect rebound height?",
            "How does stiffness affect the period of a spring?",
            "Where in its swing is the pendulum fastest?",
            "How does the load position affect rotation?",
            "How fast is the crate when it crosses the gate?",
            "Which reaches the bottom first, the wheel or the ball?",
            "How does ramp angle affect speed at the photogate?",
            "Does mass change the time it takes to fall?",
            "Does horizontal speed change the time in the air?",
            "How does release height affect the cart’s speed?",
            "Where must each load sit to balance the beam?",
            "How does time under force change momentum?",
            "How is momentum shared along each axis?"
        };

        public Part Find(int id) => parts.Find(p => p.id == id);
        public Part Add(Kind kind, float x, float z)
        {
            int id = 1;
            foreach (var p in parts) id = Math.Max(id, p.id + 1);
            var part = new Part(kind, id, x, z);
            parts.Add(part);
            return part;
        }

        public void Normalize()
        {
            if (schemaVersion < 2) { rails = true; schemaVersion = 2; }
            if (parts == null) parts = new List<Part>();
            foreach (var p in parts) p.Normalize();
            lesson = Mathf.Clamp(lesson, 0, Names.Length - 1);
        }

        static bool Pair(Part link, int a, int b) =>
            (link.a == a && link.b == b) || (link.b == a && link.a == b);

        static bool Connectable(Part p, Part q) =>
            p != null && q != null && p != q && !p.Link && !q.Link &&
            p.kind != Kind.Gate && q.kind != Kind.Gate && p.mount == 0 && q.mount == 0 &&
            ((p.Moving && !p.locked) || (q.Moving && !q.locked));

        public Part AddLink(Kind kind, int a, int b)
        {
            if (kind < Kind.Spring || kind > Kind.Hinge || parts.Count >= Limit) return null;
            Layout();
            var p = Find(a); var q = Find(b);
            if (!Connectable(p,q) || parts.Exists(k => k.kind == kind && Pair(k,a,b))) return null;
            var link = Add(kind, 0, 0);
            link.a = a; link.b = b;
            link.length = Mathf.Max(.01f, Vector3.Distance(p.Center, q.Center));
            PositionLink(link);
            return link;
        }

        void PositionLink(Part link)
        {
            var p = Find(link.a); var q = Find(link.b);
            if (p == null || q == null || p.Link || q.Link) return;
            var mid = link.kind == Kind.Hinge ? p.Center : .5f * (p.Center + q.Center);
            link.x = mid.x; link.y = mid.y; link.z = mid.z;
        }

        public void Remove(Part p)
        {
            if (p == null) return;
            parts.RemoveAll(q => q == p || (q.Link && (q.a == p.id || q.b == p.id)));
            Layout();
        }

        public static Experiment Preset(int i)
        {
            var e = new Experiment { lesson = i };
            if (i==2 || i==3 || i==17 || i==18) e.friction = 0;
            switch (i)
            {
                case 0:
                    e.Add(Kind.Cart, -.595f, .025f);
                    e.Add(Kind.Ramp, -.425f, .025f);
                    e.Add(Kind.Mat, .12f, .025f);
                    e.Add(Kind.Block, .505f, .025f);
                    e.Add(Kind.Mass, .215f, -.225f);
                    break;
                case 1:
                    foreach (float z in new[]{.16f, -.16f}) e.Add(Kind.Block, -.52f, z).speed = 1.35f;
                    foreach (float z in new[]{.16f, -.16f})
                    {
                        var mat = e.Add(Kind.Mat, -.16f, z);
                        mat.length = .86f;
                        mat.mu = z > 0 ? .14f : .56f;
                    }
                    break;
                case 2:
                    e.Add(Kind.Cart, -.48f, 0).speed = 1;
                    e.Add(Kind.Cart, .18f, 0).speed = -.4f;
                    break;
                case 3:
                    foreach (float z in new[]{.16f, -.16f}) e.Add(Kind.Cart, -.55f, z).force = .8f;
                    e.Add(Kind.Mass, -.55f, -.16f);
                    break;
                case 5:
                    for (int n = 0; n < 12; n++)
                        e.Add(Kind.Domino, -.54f + .096f*n, 0);
                    e.parts[0].tilt = -14;
                    e.parts[0].spinZ = -165;
                    break;
                case 6:
                    for (int n = 0; n < 3; n++)
                    {
                        var ball = e.Add(Kind.Ball, .34f*(n-1), 0);
                        ball.lift = .52f;
                        ball.bounce = n == 0 ? .25f : n == 1 ? .55f : .9f;
                    }
                    break;
                case 7:
                    e.Add(Kind.Block, .20f, 0);
                    var ice = e.Add(Kind.Ice, .015f, 0);
                    ice.length = 1.22f; ice.mu = 0;
                    e.Add(Kind.Anchor, -.65f, 0);
                    var spring = e.AddLink(Kind.Spring, 1, 3);
                    spring.length = .55f; spring.damping = .35f;
                    break;
                case 8:
                    e.Add(Kind.Ball, .35f, 0).lift = .36f;
                    e.Add(Kind.Anchor, 0, 0).lift = .56f;
                    e.AddLink(Kind.Rod, 1, 2);
                    break;
                case 9:
                    var beam = e.Add(Kind.Beam, 0, 0);
                    beam.free = true; beam.lift = .239f;
                    e.Add(Kind.Post, 0, 0);
                    var drop = e.Add(Kind.Ball, .205f, 0);
                    drop.lift = .54f; drop.mass = .6f;
                    var load = e.Add(Kind.Block, -.18f, 0);
                    load.free = true; load.lift = .279f; load.mass = .10f;
                    e.AddLink(Kind.Hinge, 1, 2);
                    break;
                case 10:
                    e.Add(Kind.Crate, -.45f, 0);
                    e.Add(Kind.Conveyor, -.05f, 0).length = 1.10f;
                    e.Add(Kind.Gate, .25f, 0);
                    break;
                case 11:
                    e.Add(Kind.Wheel, -.585f, .16f);
                    e.Add(Kind.Ball, -.585f, -.16f);
                    foreach (var z in new[]{.16f, -.16f})
                    {
                        var ramp = e.Add(Kind.Ramp, -.395f, z);
                        ramp.length = .62f; ramp.mu = .55f;
                    }
                    e.Add(Kind.Gate,.04f,.16f);
                    e.Add(Kind.Gate,.04f,-.16f);
                    break;
                case 12:
                    e.Add(Kind.Ball, -.62f, 0);
                    e.Add(Kind.Ramp, -.45f, 0).angle = 22;
                    e.Add(Kind.Gate, -.08f, 0);
                    for (int n = 0; n < 8; n++) e.Add(Kind.Domino, .02f + .085f*n, 0);
                    break;
                case 13:
                    // Both balls start 0.55 m above the same platform.
                    var light=e.Add(Kind.Ball,-.15f,0);
                    var heavy=e.Add(Kind.Ball,.15f,0);
                    light.mass=.1f;heavy.mass=.5f;
                    light.lift=heavy.lift=.55f;
                    light.bounce=heavy.bounce=.15f;
                    e.Add(Kind.Platform,0,0).length=.6f;
                    break;
                case 14:
                    var horizontal=e.Add(Kind.Ball,-.32f,.13f);
                    var vertical=e.Add(Kind.Ball,-.32f,-.13f);
                    horizontal.lift=vertical.lift=.55f;
                    horizontal.speed=2;
                    horizontal.bounce=vertical.bounce=.1f;
                    e.Add(Kind.Gate,.28f,.13f).height = .50f;
                    break;
                case 15:
                    e.Add(Kind.Cart,-.49f,0);
                    e.Add(Kind.Ramp,-.23f,0).length=.78f;
                    e.Add(Kind.Gate,.35f,0);
                    break;
                case 16:
                    var lever=e.Add(Kind.Beam,0,0);
                    lever.free=true; lever.lift=.239f;
                    e.Add(Kind.Post,0,0);
                    var left=e.Add(Kind.Block,-.18f,0);
                    var right=e.Add(Kind.Block,.09f,0);
                    left.free=right.free=true;
                    left.lift=right.lift=.279f;
                    left.mass=.2f;right.mass=.4f;
                    e.AddLink(Kind.Hinge,1,2);
                    break;
                case 17:
                    e.Add(Kind.Cart,-.45f,0).force=.8f;
                    e.Add(Kind.Gate,-.25f,0);
                    e.Add(Kind.Gate,.35f,0);
                    break;
                case 18:
                    var firstPuck=e.Add(Kind.Puck,-.43f,.024f);
                    var secondPuck=e.Add(Kind.Puck,.05f,-.028f);
                    firstPuck.speed=1;
                    firstPuck.bounce=secondPuck.bounce=.9f;
                    break;
            }
            e.Layout();
            return e;
        }

        // Build in the table frame. Moving or turning a supporting surface carries
        // its contents in normalized surface coordinates, including mounted loads.
        public void Layout(int changedId = 0)
        {
            Normalize();
            foreach (var p in parts)
            {
                p.payload = p.gateSpeed = p.gateTime = 0;
                p.gateCount = 0;
                p.pitch = p.tilt;
                p.y = 0;
                if (p.Link || p.Moving) continue;
                p.ClampToCanvas(rails);
                p.y = p.free ? p.lift : Ground(p) + p.lift;
            }
            foreach (var p in parts)
            {
                if (!p.Moving) continue;
                if (!p.free && changedId != 0 && p.support == changedId && p.mount == 0)
                {
                    var surface = Find(changedId);
                    if (surface != null)
                    {
                        var offset = Quaternion.Euler(0, surface.yaw, 0) * new Vector3(
                            p.along * surface.Length * surface.scale, 0, p.across * surface.Width * surface.scale);
                        p.x = surface.x + offset.x; p.z = surface.z + offset.z;
                        p.yaw = (surface.yaw + p.heading + 360) % 360;
                    }
                }
                p.support = 0;
                p.ClampToCanvas(rails);
                if (p.free) { p.y = p.lift; p.mount = 0; continue; }
                Seat(p);
            }
            // Restore existing attachments first, so adding another load cannot
            // silently steal a mounting point. Dragging a mass clears its mount.
            foreach (var p in parts)
            {
                if (p.kind != Kind.Mass || p.mount == 0) continue;
                var host = Find(p.mount);
                p.mount = 0;
                if (CanLoad(p, host)) Mount(p, host);
            }
            foreach (var p in parts)
            {
                if (p.kind != Kind.Mass || p.mount != 0 || p.free || p.lift > .0001f || p.locked) continue;
                foreach (var host in parts)
                {
                    if (CanLoad(p, host) && host.Contains(p))
                    {
                        Mount(p,host);
                        break;
                    }
                }
            }
            foreach (var p in parts) if (p.Link) PositionLink(p);
        }

        static float Ground(Part p)
        {
            var box = new Part.Shape(p);
            return p.y + box.Radius(Vector3.up) - box.center.y;
        }

        static Vector3 Normal(Part s) => s.Rotation * (Quaternion.Euler(0,0,s.kind == Kind.Ramp ? -s.angle : 0) * Vector3.up);
        static Vector3 PlanePoint(Part s) => s.kind == Kind.Ramp ? s.Center : s.Position + s.Rotation * Vector3.up * (s.Height*s.scale);

        void Seat(Part p)
        {
            p.y = Ground(p);
            Part support = null;
            foreach (var s in parts)
            {
                if (!s.Surface || Normal(s).y < .1f) continue;
                if (s.Contains(p))
                {
                    if (support == null || PlanePoint(s).y > PlanePoint(support).y) support = s;
                }
                else if (support == null && s.Coating && new Part.Shape(s).Overlaps(new Part.Shape(p)))
                    support = s;
            }
            if (support != null)
            {
                var s = support;
                if (s.kind == Kind.Ramp)
                {
                    // Align the load's long axis with the slope. Preserve an
                    // explicitly opposite heading and any user-specified tilt.
                    int delta = (p.yaw - s.yaw + 360) % 360;
                    bool reverse = delta > 90 && delta < 270;
                    p.yaw = (s.yaw + (reverse ? 180 : 0)) % 360;
                    p.pitch = p.tilt + (s.tilt - s.angle) * (reverse ? -1 : 1);
                    var local = s.ToLocal(p.Position);
                    float length = s.Length*s.scale, width = s.Width*s.scale;
                    float margin = .5f*p.Length*p.scale * Mathf.Abs(Mathf.Cos(p.pitch*Mathf.Deg2Rad));
                    float end = Mathf.Max(0, length/2 - margin);
                    float side = Mathf.Max(0, (width - p.Width*p.scale)/2);
                    var seated = s.Position + Quaternion.Euler(0,s.yaw,0) * new Vector3(
                        Mathf.Clamp(local.x,-end,end),0,Mathf.Clamp(local.z,-side,side));
                    p.x = seated.x; p.z = seated.z;
                    p.ClampToCanvas(rails);
                }
                // Solve for the height at which the closed shape just touches
                // the plane. This accounts for independent tilt, roll and scale.
                Vector3 normal = Normal(s);
                var shape = new Part.Shape(p);
                float contact = p.y + (shape.Radius(normal) -
                    Vector3.Dot(shape.center - PlanePoint(s), normal)) / normal.y;
                p.y = Mathf.Max(Ground(p),contact);
                p.support = s.id;
                var d = s.ToLocal(p.Position);
                p.along = d.x / (s.Length * s.scale);
                p.across = d.z / (s.Width * s.scale);
                p.heading = p.yaw - s.yaw;
            }
            p.y += p.lift;
        }

        bool CanLoad(Part p, Part host) => host != null && (host.kind == Kind.Cart || host.kind == Kind.Block)
            && host.payload == 0 && !p.free && !p.locked && p.lift <= .0001f
            && !parts.Exists(t => t.Link && (t.a == p.id || t.b == p.id));

        static void Mount(Part p, Part host)
        {
            host.payload = p.mass;
            p.mount = host.id; p.support = host.support;
            var point = host.Position + host.Rotation * Vector3.up * (host.Height * host.scale);
            p.x = point.x; p.z = point.z; p.y = point.y;
            p.yaw = host.yaw; p.pitch = host.pitch; p.roll = host.roll;
        }

        public void Move(Part p, float x, float z)
        {
            if (p == null || p.Link) return;
            p.x = x; p.z = z; p.mount = 0;
            Layout(p.id);
        }

        // Rectangular bounds enclose empty space above the sloping face.
        static bool AboveSlope(Part slope, Part.Shape other)
        {
            if (slope.kind == Kind.Wedge)
            {
                var top = PlanePoint(slope);
                float steepness = 2f * slope.Height / slope.Length;
                for (int side = -1; side <= 1; side += 2)
                {
                    Vector3 face = slope.Rotation * new Vector3(side*steepness,1,0).normalized;
                    if (Vector3.Dot(other.center - top, face) >= other.Radius(face) - .0005f) return true;
                }
            }
            if (slope.kind != Kind.Ramp) return false;
            Vector3 n = Normal(slope);
            return Vector3.Dot(other.center - slope.Center,n) >= other.Radius(n) - .0005f;
        }

        public string Check()
        {
            if (parts.Count > Limit) return "Use up to 80 pieces per design.";
            bool moving = false;
            var shapes = new Part.Shape[parts.Count];
            for (int i=0; i<parts.Count; i++)
            {
                var p = parts[i];
                if (p.Link)
                {
                    if (!Connectable(Find(p.a),Find(p.b)))
                        return "Connect " + p.Title + " to two separate pieces, including one unlocked body.";
                    continue;
                }
                moving |= p.Moving && !p.locked && p.mount == 0;
                var shape = shapes[i] = new Part.Shape(p);
                if (shape.center.y - shape.Radius(Vector3.up) < -.0005f)
                    return "Raise " + p.Title + " above the table.";
                if (rails && (Mathf.Abs(shape.center.x) + shape.Radius(Vector3.right) > .8005f ||
                    Mathf.Abs(shape.center.z) + shape.Radius(Vector3.forward) > .4305f))
                    return "Move or resize " + p.Title + " to fit inside the rails.";
            }
            for (int i=0; i<parts.Count; i++)
            {
                var p = parts[i];
                if (p.Link) continue;
                for (int j=i+1; j<parts.Count; j++)
                {
                    var q = parts[j];
                    if (q.Link || p.mount == q.id || q.mount == p.id ||
                        p.support == q.id || q.support == p.id) continue;
                    if (!shapes[i].Overlaps(shapes[j]) || AboveSlope(p,shapes[j]) || AboveSlope(q,shapes[i])) continue;
                    if (parts.Exists(t => t.kind == Kind.Hinge && Pair(t,p.id,q.id))) continue;
                    return "Separate " + p.Title + " and " + q.Title + " before running.";
                }
            }
            return moving ? null : "Add or unlock a moving body to run a trial.";
        }
    }
}

