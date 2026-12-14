using UnityEngine;

namespace Fieldlab
{
    public static partial class LabArt
    {
        static void ObjectModel(Builder b, Part p)
        {
            float l = p.Length, w = p.Width, h = p.Height;
            var center = .5f * h * Y;
            switch (p.kind)
            {
                case Kind.Ball:
                case Kind.Marble:
                    b.Globe(.5f * h, p.kind == Kind.Marble);
                    break;
                case Kind.Cylinder:
                case Kind.Puck:
                    bool drum = p.kind == Kind.Cylinder;
                    float radius = l * .5f;
                    b.Disk(center, radius, h, drum ? new Finish(0x2765DE) : Rubber, .003f, 36);
                    if (!drum) b.Disk(center, radius + .0002f, .007f, Mint, .0005f, 36);
                    foreach (int s in Sides)
                    {
                        b.Disk(center + s * h * .41f * Y, radius + .0002f, drum ? .007f : .002f,
                            drum ? Steel : new Finish(Slate), .0007f, 36);
                        b.Disk(center + s * h * .498f * Y, radius - .007f, .001f, Navy, .0003f, 30);
                        if (drum) b.DrumLabel(Kilos(p),center.y,radius + .0006f,s);
                    }
                    b.Label(Kilos(p), Y * (h + .001f), X, Z, .010f, White);
                    break;
                case Kind.Domino:
                    b.Box(center, V(l,h,w), Navy, .004f, .003f);
                    foreach (int face in Sides)
                    {
                        Vector3 dot = center + face * X * (l * .5f + .00028f);
                        b.Line(dot - Z * .025f, dot + Z * .025f, .002f, face * X, Steel);
                        b.Dot(dot + .033f * Y, face * X, .0055f, White);
                        foreach (int row in Sides)
                        {
                            foreach (int col in Sides)
                                b.Dot(dot + (.033f + row * .016f) * Y + col * .015f * Z,
                                    face * X, .0055f, White);
                            b.Dot(dot - (.033f + row * .012f) * Y + row * .012f * Z,
                                face * X, .0055f, White);
                        }
                    }
                    break;
                case Kind.Plank:
                    b.Box(center, V(l,h,w), 0xF5CE84, .004f, .0028f);
                    for (int i = -2; i <= 2; ++i)
                    {
                        var a = V(-.16f, h + .0002f, i * .018f);
                        b.Line(a, a + X * .32f, .0017f, Y, Wood);
                        b.Line(a + V(.025f, 0, .007f), a + V(.18f + i * .035f, 0, .006f),
                            .0012f, Y, 0xE2AA5E);
                    }
                    foreach (int s in Sides)
                    {
                        b.Line(center + V(-.16f, 0, s * .0502f), center + V(.16f, 0, s * .0502f),
                            .002f, s * Z, 0xCF9253);
                        foreach (int t in Sides)
                            b.Dot(V(.152f * s, h + .0005f, .034f * t), Y, .0038f, Slate);
                    }
                    break;
                case Kind.Crate:
                    CrateModel(b);
                    break;
                case Kind.Wheel:
                    b.Disk(center, .0725f, .046f, Rubber, .005f, 40, true);
                    foreach (int s in Sides)
                    {
                        var d = s * Z;
                        b.Disk(center + d * .023f, .054f, .001f, Navy, .00035f, 36, true);
                        b.Disk(center + d * .0236f, .046f, .001f, Amber, .00035f, 32, true);
                        b.Disk(center + d * .024f, .018f, .0015f, Steel, .0005f, 24, true);
                        b.Dot(center + d * .025f, d, .010f, Navy, 16);
                        for (int j = 0; j < 6; ++j)
                        {
                            var spoke = V(Mathf.Sin(j * Mathf.PI / 3), Mathf.Cos(j * Mathf.PI / 3), 0);
                            b.Dot(center + .034f * spoke + d * .0244f, d, .0075f, Navy);
                        }
                    }
                    for (int i = 0; i < 28; ++i)
                    {
                        var d = V(Mathf.Cos(i * Mathf.PI / 14), Mathf.Sin(i * Mathf.PI / 14), 0);
                        var tread = center + .07295f * d;
                        b.Line(tread - .017f * Z, tread + .017f * Z, .006f, d, 0x364757);
                    }
                    break;
                case Kind.Cone:
                    b.Disk(.004f * Y, .05f, .008f, Orange, .002f, 36);
                    float Radius(float y) => Mathf.Lerp(.046f, .005f, (y - .008f) / .135f);
                    var levels = new[] { .008f, .061f, .09f, .143f };
                    for (int j = 0; j < levels.Length - 1; ++j)
                    {
                        float a = levels[j], c = levels[j + 1];
                        b.Taper(a * Y, c * Y, Radius(a), Radius(c), j == 1 ? White : Orange, 36);
                    }
                    b.Disk(.143f * Y, .005f, .004f, Orange, .0018f);
                    break;
                case Kind.Hoop:
                    b.Coil(center, .076f, .0165f, Mint, stripe: new Finish(0xD1FFF7));
                    break;
                case Kind.Beam:
                    int ticks = Mathf.FloorToInt(l * 50f + .0001f) - 1;
                    b.Box(center, V(l,h,w), Violet, .005f, .002f);
                    b.Box((h - .00045f) * Y, V(l - .013f, .001f, w - .012f), 0x633ACE, .003f, .0002f);
                    foreach (int s in Sides)
                    {
                        var n = s * Z;
                        b.Dot(center + (w * .5f + .0003f) * n, n, .012f, Lilac, 24);
                        b.Dot(center + (w * .5f + .0005f) * n, n, .006f, Navy, 16);
                        for (int k = -ticks; k <= ticks; ++k)
                        {
                            var tick = V(k * .01f, h + .0004f, s * .034f);
                            b.Line(tick, tick - n * (k % 5 == 0 ? .017f : .008f), .0017f, Y, Lilac);
                        }
                    }
                    for (int j = -(ticks-1)/5; j <= (ticks-1)/5; ++j)
                        b.Label((j * 5).ToString(), V(j * .05f, h + .0004f, 0), X, Z, .012f, White);
                    break;
            }
        }

        static void CrateModel(Builder b)
        {
            var center = .070f * Y;
            b.Box(center, V(.132f,.132f,.132f), Grain, .002f, .001f);
            foreach (int s in Sides)
            foreach (int t in Sides)
            {
                b.Box(center + V(.062f * s, .062f * t, 0), V(.016f,.016f,.14f), Wood,.0015f,.0007f);
                b.Box(center + V(.062f * s, 0, .062f * t), V(.016f,.116f,.016f), Wood,.0015f,.0007f);
                b.Box(center + V(0, .062f * s, .062f * t), V(.116f,.016f,.016f), Wood,.0015f,.0007f);
                foreach (Vector3 n in new[] { s * X, s * Y, s * Z })
                {
                    Vector3 up = Mathf.Abs(n.y) > .5f ? Z : Y;
                    Vector3 right = Vector3.Cross(n, up);
                    Vector3 mid = center + n * .0665f;
                    Vector3 brace = .053f * (right + t * up);
                    b.Line(mid - brace, mid + brace, .015f, n, Wood);
                    foreach (int side in Sides)
                        b.Dot(center + n * .0703f + .062f * (t * right + side * up), n, .0027f, Dark, 8);
                }
            }
        }
    }
}
