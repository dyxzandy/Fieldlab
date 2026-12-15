using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.Rendering;

namespace Fieldlab
{
    /// <summary>
    /// Tabletop models in metres. Each static assembly becomes a single mesh.
    /// Moving axles have separate local pivots. No artwork participates in physics.
    /// </summary>
    public static partial class LabArt
    {
        static readonly Vector3 X = Vector3.right, Y = Vector3.up, Z = Vector3.forward;
        static readonly int[] Sides = { -1, 1 };
        const int Navy = 0x19354D, Slate = 0x48657A, Dark = 0x172739;
        const int White = 0xF5FAFF, Teal = 0x0AABA7, Amber = 0xFFB32E;
        static readonly Finish Steel = new Finish(0xB7CDD9, .56f, .43f);
        static readonly Finish Nickel = new Finish(0x91A8B7, .46f, .38f);
        static readonly Finish Rubber = new Finish(0x202D3C, .13f);
        static Material material;
        static Material Paint
        {
            get
            {
                // Keeping the shader in Resources also includes it in device builds.
                if (material == null)
                    material = new Material(Resources.Load<Shader>("FieldlabSurface")) { name = "Fieldlab finishes" };
                return material;
            }
        }

        public static void Table(Transform parent, bool rails = true)
        {
            var b = new Builder();
            var stops = new Builder();
            b.Box(V(0, -.036f, 0), V(1.6f, .043f, .86f), Navy, .038f, .007f);
            b.Box(V(0, -.016f, 0), V(1.595f, .005f, .855f), Teal, .036f, .001f);
            b.Box(V(0, -.007f, 0), V(1.6f, .014f, .86f), 0xE4EDF2, .038f, .004f, grid: true);

            foreach (int side in Sides)
            {
                // Shallow bumpers mark the limits of travel. The ruler uses the same
                // signed coordinate from either side of the bench.
                stops.Box(V(0, -.003f, .434f * side), V(1.494f, .018f, .009f), Navy, .004f, .002f);
                stops.Box(V(.804f * side, -.003f, 0), V(.009f, .018f, .764f), Navy, .004f, .002f);
                for (int tick = -7; tick <= 7; tick++)
                    b.Label((tick * 10).ToString(CultureInfo.InvariantCulture),
                        V(tick * .1f, .00032f, side * .407f),
                        -side * X, -side * Z, .014f, Navy);
                b.Label("cm", V(-side * .745f, .00032f, side * .407f),
                    -side * X, -side * Z, .013f, Slate);
                foreach (int end in Sides)
                {
                    Vector3 pivot = V(.776f * end, 0, .401f * side);
                    b.Disk(pivot, .007f, .0006f, Nickel, .0002f, 14);
                    b.Line(pivot + V(-.003f, .00055f, .0015f),
                        pivot + V(.003f, .00055f, -.0015f), .0015f, Y, Slate);
                    b.Disk(V(.741f * end, -.061f, .37f * side), .025f, .009f, Rubber, .002f);
                }
            }
            b.Bake(parent, "Metric bench");
            stops.Bake(parent, "Edge stops");
            if (!rails) Rails(parent, false);
        }

        public static void Rails(Transform parent, bool enabled)
        {
            var stops = parent.Find("Edge stops");
            if (stops != null) stops.gameObject.SetActive(enabled);
        }

        // This grid is a single shadow receiver with no moving physics shapes.
        // Its procedural lines remain fixed to the experiment's metre coordinates.
        internal static Transform CanvasFloor(Transform parent)
        {
            var surface = new GameObject("Canvas floor");
            surface.transform.SetParent(parent,false);
            var owner = surface.AddComponent<LabArtMesh>();
            owner.generated = new Mesh {
                name = "Canvas plane",
                vertices = new[] { V(-.5f,0,-.5f), V(-.5f,0,.5f), V(.5f,0,.5f), V(.5f,0,-.5f) },
                normals = new[] { Y, Y, Y, Y },
                triangles = new[] { 0,1,2, 0,2,3 }
            };
            owner.generated.UploadMeshData(true);
            surface.AddComponent<MeshFilter>().sharedMesh = owner.generated;
            owner.generatedMaterial = new Material(Resources.Load<Shader>("FieldlabCanvas")) { name = "Metric grid" };
            var receiver = surface.AddComponent<MeshRenderer>();
            receiver.sharedMaterial = owner.generatedMaterial;
            receiver.shadowCastingMode = ShadowCastingMode.Off;
            receiver.receiveShadows = true;
            return surface.transform;
        }

        public static void Item(Transform parent, Part part)
        {
            var b = new Builder();
            if (part.Link) return;
            if (part.kind == Kind.Cart)
            {
                Cart(b, part, parent);
                return;
            }
            // Fixtures generate their own rails and markings along X. Keep
            // those measured spans and stretch each remaining axis once, on
            // the artwork only. Colliders use the real dimensions directly.
            var actual = part;
            if (part.kind != Kind.Gate && part.kind != Kind.Block && part.kind != Kind.Platform &&
                part.kind != Kind.Mat && part.kind != Kind.Ramp && part.kind != Kind.Steps)
            {
                part = actual.Copy();
                part.ResetSize();
                if (part.Stretch || part.kind == Kind.Beam) part.length = actual.Length;
            }
            parent.localScale = V(actual.Length / part.Length,
                part.kind == Kind.Ramp ? 1 : actual.Height / part.Height, actual.Width / part.Width);
            b.stretch = parent.localScale;
            switch (part.kind)
            {
                case Kind.Block: Block(b, part); break;
                case Kind.Mass: Mass(b, part); break;
                case Kind.Ramp: Ramp(b, part); break;
                case Kind.Mat: Mat(b, part); break;
                case Kind.Ball: case Kind.Marble: case Kind.Cylinder: case Kind.Puck:
                case Kind.Domino: case Kind.Plank: case Kind.Crate: case Kind.Wheel:
                case Kind.Cone: case Kind.Hoop: case Kind.Beam:
                    ObjectModel(b, part); break;
                case Kind.Platform: case Kind.Wall: case Kind.Bumper: case Kind.Post:
                case Kind.Steps: case Kind.Wedge: case Kind.Trampoline: case Kind.Conveyor:
                case Kind.Ice: case Kind.Sand: case Kind.Anchor: case Kind.Gate:
                    Fixture(b, part, parent); break;
                default: return; // Links are drawn by Link() in the shared table frame.
            }
            b.Bake(parent, part.kind + " shell");
        }

        public static void Highlight(Transform parent, Part part)
        {
            var b = new Builder();
            if (part.kind != Kind.Ramp && part.Height > .020f)
            {
                // Three-axis brackets remain visible if a body tips over, lifts off
                // or rotates with its local bottom facing away from the camera.
                float legLength = Mathf.Min(.028f, .28f * Mathf.Min(part.Length, part.Width));
                var cyan = new Finish(0x0DE4E1, .24f, 0, 154);
                var blue = new Finish(0x235DEB, .24f, 0, 154);
                foreach (int s in Sides)
                foreach (int t in Sides)
                foreach (int u in Sides)
                {
                    var corner = V(s * (part.Length * .5f + .009f),
                        u < 0 ? .0035f : part.Height + .007f, t * (part.Width * .5f + .009f));
                    var paint = u<0 ? blue : cyan;
                    b.Bar(corner, corner - X * (s * legLength), .0045f, paint);
                    b.Bar(corner, corner - Y * (u * Mathf.Min(legLength, .24f * part.Height)), .0045f, paint);
                    b.Bar(corner, corner - Z * (t * legLength), .0045f, paint);
                }
                b.Bake(parent, "Selection", cast: false);
                return;
            }
            float w = part.Width * .5f + .014f;
            float l = part.Length * .5f + .014f;
            float leg = Mathf.Min(.042f, w * .54f);
            foreach (int s in Sides)
            foreach (int t in Sides)
            {
                Vector3 p = V(s * l, .004f, t * w);
                for (int pass = 0; pass < 2; ++pass)
                {
                    var paint = pass == 0 ? new Finish(0xFFFFFF) : new Finish(0x235DEB, .2f, 0, 180);
                    float width = pass == 0 ? .0105f : .0065f;
                    p.y += .00045f;
                    b.Line(p + .5f * width * s * X, p - s * leg * X, width, Y, paint);
                    b.Line(p, p - t * leg * Z, width, Y, paint);
                }
            }
            b.Bake(parent, "Selection", cast: false);
        }

        /// <param name="degrees">Positive distance travelled along +X, divided by wheel radius and converted to degrees.</param>
        public static void Wheels(Transform parent, float degrees)
        {
            Quaternion spin = Quaternion.AngleAxis(-degrees, Z);
            Transform a = parent.Find("Axle A");
            Transform b = parent.Find("Axle B");
            if (a != null) a.localRotation = spin;
            if (b != null) b.localRotation = spin;
        }

        static string Kilos(Part p) => p.mass.ToString("0.##", CultureInfo.InvariantCulture) + " kg";

        static void Cart(Builder b, Part p, Transform parent)
        {
            // Construct each component in metres. A longer platform gets more
            // ribs and a longer wheelbase while the bearings and trim stay round.
            float l = p.Length, h = p.Height, w = p.Width;
            float r = p.WheelRadius, tread = p.TyreWidth, bottom = p.ChassisBottom;
            float deck = h - bottom, unit = Mathf.Min(r, deck, w * .26f);
            float cap = .36f * unit, edge = .15f * unit, span = l - 2 * cap;
            float bed = span - 7 * edge, bedWidth = w - 6 * edge;
            b.Box(Y * (bottom + .47f * deck), V(span,.94f * deck,w - .18f * edge),
                0x2463E8,edge,.65f * edge);
            b.Box(Y * (bottom + .06f * deck), V(span + .4f * edge,.12f * deck,w - edge),
                0x1545AD,.34f * edge,.21f * edge);
            b.Box(Y * (h - .076f * deck), V(span - 2 * edge,.15f * deck,w - 2 * edge),
                0x5187F6,.47f * edge,.20f * edge);
            b.Box(Y * (h - .042f * deck), V(bed,.074f * deck,bedWidth),0x1746A2,.45f * edge,.18f * edge);
            int count = Mathf.Max(3,Mathf.RoundToInt(bed / (.64f * unit)));
            float pitch = bed / count;
            for (int i = 0; i < count; ++i)
                b.Box(V((i + .5f - count * .5f) * pitch,h - .013f * deck,0),
                    V(.24f * pitch,.026f * deck,bedWidth - edge),0x3868C5,.22f * edge,.08f * edge);

            foreach (int s in Sides)
            {
                b.Box(V(s * .5f * (l - cap),bottom + .5f * deck,0),
                    V(cap,.78f * deck,w - .5f * edge),Rubber,.67f * edge,.3f * edge);
                b.Box(V(0,bottom + .81f * deck,s * (w * .5f - edge * .055f)),
                    V(span - 3 * edge,.30f * edge,.11f * edge),0xA0C7FF,.04f * edge,.03f * edge);
                b.FittedLabel(Kilos(p),V(0,bottom + .47f * deck,s * (w * .5f - .02f * edge)),
                    -s * X,Y,Mathf.Min(.49f * deck,.80f * r),.67f * l,White);

                float x = s * p.AxleOffset;
                b.Disk(V(x,r,0),r * .14f,w - 2 * tread,Steel,.07f * edge,16,true);
                var axle = new Builder();
                foreach (int side in Sides)
                {
                    b.Disk(V(s * (span * .5f - 2.2f * edge),h - .046f * deck,side * (w * .5f - 2.2f * edge)),
                        .71f * edge,.09f * deck,Steel,.12f * edge,12);
                    b.Box(V(x,(r + bottom) * .5f,side * (p.Track - .91f * tread)),
                        V(1.08f * r,bottom - .54f * r,tread * .57f),Navy,.7f * edge,.18f * edge);
                    Vector3 d = side * Z, c = p.Track * d;
                    axle.Disk(c,r,.87f * tread,Rubber,.12f * tread,40,true);
                    axle.Disk(c + d * (.43f * tread),.86f * r,.038f * tread,Dark,.012f * tread,36,true);
                    axle.Disk(c + d * (.45f * tread),.63f * r,.046f * tread,Amber,.018f * tread,32,true);
                    axle.Disk(c + d * (.47f * tread),.305f * r,.027f * tread,Navy,.01f * tread,24,true);
                    axle.Disk(c + d * (.485f * tread),.17f * r,.03f * tread,Steel,.01f * tread,6,true);
                    for (int j = 0; j < 3; ++j)
                    {
                        float a = j * Mathf.PI * 2 / 3;
                        axle.Dot(c + d * (.475f * tread) + .46f * r * V(Mathf.Cos(a),Mathf.Sin(a),0),
                            d,.073f * r,0xBC701E,10);
                    }
                }
                axle.Bake(parent,s < 0 ? "Axle A" : "Axle B",V(x,r,0));
            }
            b.Bake(parent,"Cart shell");
        }

        static void Block(Builder b, Part p)
        {
            float l = p.Length, h = p.Height, w = p.Width;
            float r = Mathf.Min(l,h,w) * .082f;
            float badgeHeight = Mathf.Min(h * .32f,l * .275f,.045f);
            float badgeWidth = Mathf.Min(.77f * l,badgeHeight * 3.8f);
            b.Box(.5f * h * Y,V(l,h,w),0xFE8032,r,.65f * r);
            b.Box(1.32f * r * Y,V(l + .0005f,.75f * r,w + .0005f),0xD9581F,r,.08f * r);
            b.Box(h * Y,V(l - 2.5f * r,.00045f,w - 2.5f * r),0xFF9C43,.7f * r,.0001f);
            foreach (int s in Sides)
            {
                b.Box(V(0,.52f * h,.5f * w * s),V(badgeWidth,badgeHeight,.001f),Navy,.00045f,.0002f);
                b.FittedLabel(Kilos(p),V(0,.52f * h,(w * .5f + .0008f) * s),-s * X,Y,
                    .5f * badgeHeight,.88f * badgeWidth,White);
                b.Box(V(l * .5f * s,.8f * h,0),V(.001f,.6f * r,.6f * w),0xFFD39B,.0004f,.0002f);
                foreach (int t in Sides)
                    b.Disk(V((l * .5f - 2.5f * r) * t,h + .00025f,(w * .5f - 2.5f * r) * s),
                        .4f * r,.0005f,0xD9581F,.0001f,12);
            }
        }

        static void Mass(Builder b, Part p)
        {
            b.Disk(.0375f * Y, .0357f, .071f, Navy, .0015f, 36);
            b.Disk(.0375f * Y, .0362f, .005f, 0x12B8B9, .0008f, 36);
            foreach (int s in Sides)
            {
                b.Disk((.0375f + .021f * s) * Y, .0375f, s < 0 ? .033f : .032f, Steel, .0025f, 40);
                b.Disk((.0375f + .028f * s) * Y, .0377f, .002f, Nickel, .0005f, 40);
            }
            b.Disk(.0742f * Y, .032f, .0016f, Dark, .0006f, 36);
            b.Label(Kilos(p), .0753f * Y, X, Z, .010f, White);
        }

        static void Ramp(Builder b, Part p)
        {
            float l = p.Length, w = p.Width, h = Mathf.Tan(p.angle * Mathf.Deg2Rad) * l;
            if (h < .0005f)
            {
                b.Box(-.0035f * Y, V(l, .008f, w), Slate, .003f, .001f);
                foreach (int s in Sides)
                {
                    Vector3 edge = V(0,.0008f,s * (w * .5f - .010f));
                    b.Line(edge - .5f * l * X, edge + .5f * l * X,.011f,Y,0xFFC23F);
                }
                return;
            }
            // Side view of the inclined deck, tapering to the actual collision plane at its toe.
            float thickness = Mathf.Min(.017f, h * .24f);
            float toeX = l * (1f - thickness / h);
            Vector3 start = V(-l * .5f, h, 0), toe = .5f * l * X;
            Vector3 downhill = (toe - start).normalized;
            Vector3 normal = Vector3.Cross(Z, downhill);
            float run = (toe - start).magnitude;
            b.Prism(new[] { start, toe, V(toeX - l * .5f, 0, 0), start - thickness * Y }, w, Slate);

            foreach (int s in Sides)
            {
                float edge = s * (w * .5f - .010f);
                float lip = s * (w * .5f + .00025f);
                b.Line(start + edge * Z + normal * .00025f, toe + edge * Z + normal * .00025f,
                    .011f, normal, 0xFFC23F);
                for (float x = .025f; x < run - .01f; x += .025f)
                {
                    Vector3 mark = start + x * downhill + normal * .00046f + edge * Z;
                    float size = Mathf.RoundToInt(x / .025f) % 4 == 0 ? .013f : .006f;
                    b.Line(mark - s * .005f * Z, mark - s * (.005f + size) * Z, .0017f, normal, Navy);
                }
                b.Line(start - .4f * thickness * Y + lip * Z,
                    Vector3.Lerp(start, toe, toeX / l) - .4f * thickness * Y + lip * Z,
                    .38f * thickness, s * Z, 0xFFC23F);

                float z = s * (w * .5f - .020f);
                const float depth = .022f;
                float foot = Mathf.Min(.010f, h * .1f);
                float rail = Mathf.Min(.016f, h * .13f);
                Vector3 Base(float f) => V((f - .5f) * l, 0, z);
                Vector3 Peak(float f) => Base(f) + Y * (h * (1 - f) - thickness);
                b.Prism(new[] { Base(.015f), Base(.22f), Peak(.22f), Peak(.015f) }, depth, 0x223D53);
                b.Prism(new[] { Base(.60f), Base(toeX / l), Peak(.60f) }, depth, 0x223D53);
                b.Box(V(-.18f * l, foot * .5f, z), V(.61f * l, foot, depth), Navy, .002f, .0006f);
                b.Beam(Peak(.21f) - rail * .5f * Y, Base(.405f) + Y * foot, rail, depth, Navy);
                b.Beam(Base(.405f) + Y * foot, Peak(.60f) - rail * .5f * Y, rail, depth, Navy);
                var label = p.angle.ToString("0.#", CultureInfo.InvariantCulture) + "°";
                float font = Mathf.Min(.021f, .041f * l, .22f * h);
                b.Label(label, Base(.115f) + Y * (.45f * (h - thickness)) + s * Z * (depth * .5f + .0003f),
                    -s * X, Y, font, 0xFFF4CB);
            }
        }

        static void Mat(Builder b, Part p)
        {
            float h = p.Height;
            float rough = Mathf.Clamp01(p.mu);
            Finish tread = new Finish(Color.Lerp(new Color32(96, 219, 199, 255),
                new Color32(17, 128, 139, 255), rough), .4f - .3f * rough);
            b.Box(Y * (.5f * h), V(p.Length, h, p.Width), 0x115964, .012f, .0008f);
            b.Box(Y * (h - .00035f), V(p.Length - .009f, .001f, p.Width - .009f), tread, .009f, .0003f);
            float x = p.Length * .5f - .018f;
            float z = p.Width * .5f - .019f;
            float pitch = Mathf.Lerp(.044f, .020f, rough);
            // A denser tread identifies a higher friction setting.
            for (float u = -x; u <= x; u += pitch)
            {
                for (int k = 0; k < 6; ++k)
                {
                    int s = k % 2 == 0 ? 1 : -1;
                    Vector3 a = V(u + s * .006f, h + .00037f, (k / 3f - 1) * z);
                    Vector3 c = V(u - s * .006f, h + .00037f, ((k + 1) / 3f - 1) * z);
                    b.Line(a, c, .0038f, Y, 0x0F636F);
                }
            }
        }

        static Vector3 V(float x, float y, float z) => new Vector3(x, y, z);

        readonly struct Finish
        {
            internal readonly Color32 paint;
            internal readonly Vector3 surface;
            internal Finish(int rgb, float gloss = .31f, float metal = 0, byte glow = 0)
            {
                paint = new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, glow);
                surface = V(gloss, metal, 0);
            }
            internal Finish(Color color, float gloss)
            {
                color.a = 0;
                paint = color;
                surface = V(gloss, 0, 0);
            }
            public static implicit operator Finish(int rgb) => new Finish(rgb);
        }

        sealed partial class Builder
        {
            readonly List<Vector3> points = new List<Vector3>(768);
            readonly List<Vector3> normals = new List<Vector3>(768);
            readonly List<Color32> paint = new List<Color32>(768);
            readonly List<Vector3> finish = new List<Vector3>(768);
            readonly List<int> triangles = new List<int>(1536);

            int Vertex(Vector3 point, Vector3 normal, Finish coat, bool grid = false)
            {
                points.Add(point);
                normals.Add(normal);
                paint.Add(coat.paint);
                finish.Add(grid ? coat.surface + Z : coat.surface);
                return points.Count - 1;
            }

            void Triangle(int a, int b, int c)
            {
                triangles.Add(a);
                triangles.Add(b);
                triangles.Add(c);
            }

            void Quad(int a, int b, int c, int d)
            {
                Triangle(a, b, c);
                Triangle(a, c, d);
            }

            public void Line(Vector3 from, Vector3 to, float width, Vector3 normal, Finish coat)
            {
                var half = Vector3.Cross(normal, to - from).normalized * (.5f * width);
                Quad(Vertex(from - half, normal, coat), Vertex(to - half, normal, coat),
                     Vertex(to + half, normal, coat), Vertex(from + half, normal, coat));
            }

            public void Bar(Vector3 from, Vector3 to, float width, Finish coat)
            {
                Vector3 center = (to + from) * .5f;
                Vector3 size = to - from;
                Vector3 a = .5f * (Mathf.Abs(size.x) + width) * X;
                Vector3 b = .5f * (Mathf.Abs(size.y) + width) * Y;
                Prism(new[] { center - a - b, center + a - b, center + a + b, center - a + b },
                    Mathf.Abs(size.z) + width, coat);
            }

            public void Box(Vector3 center, Vector3 size, Finish coat, float radius, float bevel, bool grid = false)
            {
                float corner = Mathf.Min(radius, Mathf.Min(size.x, size.z) * .49f);
                Extrude(center, size * .5f, coat, corner, bevel, radius < .005f ? 2 : 4, false, false, grid);
            }

            public void Disk(Vector3 center, float radius, float height, Finish coat,
                float bevel, int count = 24, bool axle = false)
            {
                Extrude(center, V(radius, height * .5f, radius), coat, radius, bevel, count, true, axle, false);
            }

            // Four perimeter loops give a smoothly lit bevel without a subdivision modifier.
            void Extrude(Vector3 center, Vector3 ext, Finish coat, float radius, float bevel,
                int steps, bool disk, bool axle, bool grid)
            {
                int n = disk ? steps : 4 * (steps + 1);
                int first = points.Count;
                Vector3 Spin(Vector3 p) => axle ? V(p.x, -p.z, p.y) : p;
                float cut = Mathf.Min(bevel, Mathf.Min(ext.y, radius) * .98f);
                for (int j = 0; j < n; ++j)
                {
                    int k = j / (steps + 1);
                    float t = disk ? j * 2f * Mathf.PI / n :
                        (k + (float)(j % (steps + 1)) / steps) * Mathf.PI * .5f;
                    Vector3 radial = V(Mathf.Cos(t), 0, Mathf.Sin(t));
                    Vector3 corner = V((k == 0 || k == 3 ? 1 : -1) * (ext.x - radius),
                        0, (k < 2 ? 1 : -1) * (ext.z - radius));
                    Vector3 wall = corner + radial * radius, rim = wall - radial * cut;
                    Vertex(center + Spin(rim - ext.y * Y), -Spin(Y), coat);
                    Vertex(center + Spin(wall - (ext.y - cut) * Y), Spin(radial), coat);
                    Vertex(center + Spin(wall + (ext.y - cut) * Y), Spin(radial), coat);
                    Vertex(center + Spin(rim + ext.y * Y), Spin(Y), coat, grid);
                }
                int bottom = Vertex(center - ext.y * Spin(Y), -Spin(Y), coat);
                int top = Vertex(center + ext.y * Spin(Y), Spin(Y), coat, grid);
                for (int j = 0; j < n; ++j)
                {
                    int a = first + 4 * j, b = first + 4 * ((j + 1) % n);
                    Triangle(bottom, a, b);
                    Triangle(top, b + 3, a + 3);
                    for (int k = 0; k < 3; ++k) Quad(a + k, a + k + 1, b + k + 1, b + k);
                }
            }

            // Convex side profile, extruded in Z. Input winding can be either direction.
            public void Prism(Vector3[] face, float depth, Finish coat)
            {
                int n = face.Length;
                if (Vector3.Cross(face[1] - face[0], face[2] - face[0]).z < 0)
                    System.Array.Reverse(face);
                var dz = depth * .5f * Z;
                int first = points.Count;
                foreach (var p in face)
                {
                    Vertex(p + dz, Z, coat);
                    Vertex(p - dz, -Z, coat);
                }
                for (int j = 1; j < n - 1; j++)
                {
                    Triangle(first, first + 2 * j, first + 2 * j + 2);
                    Triangle(first + 1, first + 2 * j + 3, first + 2 * j + 1);
                }
                for (int j = 0; j < n; ++j)
                {
                    Vector3 a = face[j], b = face[(j + 1) % n];
                    Vector3 normal = Vector3.Cross(b - a, Z).normalized;
                    Quad(Vertex(a - dz, normal, coat), Vertex(b - dz, normal, coat),
                         Vertex(b + dz, normal, coat), Vertex(a + dz, normal, coat));
                }
            }

            public void Beam(Vector3 a, Vector3 b, float width, float depth, Finish coat)
            {
                Vector3 side = Vector3.Cross(b - a, Z).normalized * (width * .5f);
                Prism(new[] { a - side, b - side, b + side, a + side }, depth, coat);
            }

            // Small, font-independent engraved labels. Each pair of digits is a pen position
            // in a 4 by 7 design grid. Spaces lift the pen.
            static string Glyph(char c)
            {
                switch (c)
                {
                    case '0': return "103041463717060110";
                    case '1': return "052720 0040";
                    case '2': return "061737464534010040";
                    case '3': return "061737464534 14344341301001";
                    case '4': return "30370343";
                    case '5': return "470704344341301001";
                    case '6': return "473717060110304143341403";
                    case '7': return "074710";
                    case '8': return "103041433414030110 1404061737464434";
                    case '9': return "010030414637170604133344";
                    case '+': return "0343 2125";
                    case 'A': return "000417374440 0343";
                    case 'V': return "0704204447";
                    case 'W': return "07011024304147";
                    case 'Ω': return "001012030617374643323040";
                    case 'O': return "103041463717060110";
                    case 'N': return "00074047";
                    case 'F': return "000747 0434";
                    case 'C': return "461706011040";
                    case 'H': return "0007 0444 4740";
                    case 'L': return "070040";
                    case 'E': return "47070040 0434";
                    case 'D': return "00072746301000";
                    case 'µ': return "0005 0312324245 4240";
                    case 'l': return "07171020";
                    case 'x': return "0540 0045";
                    case '-': return "0343";
                    case '.': return "1011";
                    case '°': return "1506172615";
                    case 'k': return "0007 0145 1340";
                    case 'g': return "4535150403133344 45413000";
                    case 'c': return "451504011040";
                    case 'm': return "00051524354540 2420";
                    default: return "";
                }
            }

            static int Advance(char c) => c == '.' ? 3 : c == ' ' || c == '°' ? 4 : 6;

            public Vector3 stretch = Vector3.one;

            public void FittedLabel(string text, Vector3 at, Vector3 right, Vector3 up,
                float height, float width, Finish coat)
            {
                float units = 0;
                foreach (char c in text) units += Advance(c);
                Label(text,at,right,up,Mathf.Min(height,7f * width / units),coat);
            }

            public void Label(string text, Vector3 at, Vector3 right, Vector3 up, float height, Finish coat)
            {
                int first = points.Count;
                float total = -2;
                foreach (char c in text) total += Advance(c);
                float x = -.5f * total, unit = height / 7;
                Vector3 normal = Vector3.Cross(up, right);
                foreach (char c in text)
                {
                    var path = Glyph(c);
                    Vector3 previous = at;
                    bool down = false;
                    for (int j = 0; j < path.Length;)
                    {
                        if (path[j] == ' ') { down = false; j++; continue; }
                        Vector3 point = at + unit * ((x + (path[j++] - '0')) * right +
                                                    (path[j++] - '0' - 3.5f) * up);
                        if (down)
                        {
                            Vector3 cap = (point - previous).normalized * (.38f * unit);
                            Line(previous - cap, point + cap, unit * .98f, normal, coat);
                        }
                        previous = point;
                        down = true;
                    }
                    x += Advance(c);
                }
                // Compensate lettering on faces that are still scaled by their
                // parent (e.g. the curved side of a cylinder).
                float sx = Vector3.Scale(stretch,right).magnitude;
                float sy = Vector3.Scale(stretch,up).magnitude;
                if (Mathf.Approximately(sx,sy)) return;
                Vector3 axis = sx > sy ? right : up;
                float correction = Mathf.Min(sx,sy) / Mathf.Max(sx,sy) - 1;
                for (int i = first; i < points.Count; ++i)
                    points[i] += axis * (Vector3.Dot(points[i] - at,axis) * correction);
            }

            public Transform Bake(Transform parent, string name, Vector3 offset = default, bool cast = true)
            {
                var mesh = new Mesh { name = name };
                mesh.SetVertices(points);
                mesh.SetNormals(normals);
                mesh.SetColors(paint);
                mesh.SetUVs(0, finish);
                mesh.SetTriangles(triangles, 0);
                mesh.UploadMeshData(true);
                var child = new GameObject(name);
                child.transform.SetParent(parent, false);
                child.transform.localPosition = offset;
                child.AddComponent<MeshFilter>().sharedMesh = mesh;
                child.AddComponent<LabArtMesh>().generated = mesh;
                var renderer = child.AddComponent<MeshRenderer>();
                renderer.sharedMaterial = Paint;
                if (!cast)
                {
                    renderer.shadowCastingMode = ShadowCastingMode.Off;
                    renderer.receiveShadows = false;
                }
                return child.transform;
            }
        }
    }
}
