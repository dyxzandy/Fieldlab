using UnityEngine;

namespace Fieldlab
{
    public static partial class LabArt
    {
        static void Fixture(Builder b, Part p, Transform parent)
        {
            float l = p.Length, w = p.Width, h = p.Height;
            float x = l * .5f, z = w * .5f;
            switch (p.kind)
            {
                case Kind.Platform:
                    var platform = new Part.PlatformFrame(p);
                    for (int i = 0; i < Part.PlatformFrame.Members; ++i)
                    {
                        if (platform.Member(i,out var at,out var size) == Kind.Block)
                        {
                            b.Box(at,size,Sky,.009f,.002f);
                            b.Box(at - size.y * .38f * Y,V(l + .0002f,size.y * .20f,w + .0002f),
                                Navy,.009f,.0005f);
                        }
                        else
                        {
                            b.Disk(at,size.x * .5f,size.y,i <= 4 ? Steel : Rubber,.001f,24);
                            if (i <= 4) b.Dot(V(at.x,h + .0002f,at.z),Y,.005f,Slate);
                        }
                    }
                    break;
                case Kind.Wall:
                    b.Box(.5f * h * Y, V(l,h,w), Navy,.005f,.003f);
                    b.Box((h - .016f) * Y, V(l + .0005f,.017f,w + .0005f), Amber,.005f,.001f);
                    foreach (int s in Sides)
                    {
                        Vector3 outer = (z + .0003f) * s * Z;
                        for (float u = -x + .025f; u < x - .02f; u += .046f)
                            b.Line(outer + V(u - .008f,.125f,0), outer + V(u + .008f,.143f,0),
                                .012f, s * Z, Navy);
                        b.Box(V(s * (x - .011f), .014f, 0), V(.022f,.028f,w + .001f), Nickel,.003f,.001f);
                    }
                    break;
                case Kind.Bumper:
                    b.Box(.5f * h * Y, V(l,h,w), Red,.015f,.006f);
                    b.Box(.014f * Y, V(l + .0005f,.009f,w + .0005f), 0xA32445,.014f,.001f);
                    foreach (int s in Sides)
                    {
                        Vector3 face = (z + .0004f) * s * Z;
                        for (float d = -x + .034f; d < x - .020f; d += .028f)
                            b.Line(face + V(d - .009f,.026f,0), face + V(d + .009f,.059f,0), .008f, s * Z, 0xFFC4BB);
                    }
                    break;
                case Kind.Post:
                    b.Disk(.5f * h * Y, .030f,h, Amber,.003f,28);
                    foreach (int s in Sides)
                    {
                        float y = h * .5f + s * (h * .5f - .011f);
                        b.Disk(y * Y, .0325f,.022f, Navy,.002f,28);
                        b.Disk((y - .016f * s) * Y, .0303f,.005f, Nickel,.0009f,28);
                        b.Dot(V(0,h * .5f,.0305f * s), s * Z, .009f, Navy,16);
                    }
                    b.Dot((h + .0002f) * Y,Y,.021f, Steel,24);
                    break;
                case Kind.Steps:
                    for (int j = 0; j < 4; ++j)
                    {
                        float height = h * (4 - j) * .25f;
                        var basePoint = X * ((j - 1.5f) * .25f * l);
                        b.Box(basePoint + Y * (.5f * height), V(.25f*l,height,w), j % 2 == 0 ? Slate : 0x59788E,
                            .002f,.001f);
                        b.Box(basePoint + Y * (height - .0025f), V(.25f*l,.0055f,w + .0005f),
                            Sky,.002f,.0005f);
                        var edge = basePoint + V(.125f * l - .008f, height + .0005f,0);
                        b.Line(edge - (z - .004f) * Z, edge + (z - .004f) * Z, .008f,Y, Amber);
                        foreach (int s in Sides)
                            b.FittedLabel((4-j).ToString(),basePoint + V(0,height - Mathf.Min(.026f,.47f * height),s * (z + .0004f)),
                                -s * X,Y,Mathf.Min(.017f,height * .41f),l * .17f,White);
                    }
                    break;
                case Kind.Wedge:
                    b.Prism(new[] { -x * X, h * Y, x * X }, w, Amber);
                    foreach (int s in Sides)
                    {
                        var at = V(0,h * .34f,(z + .00035f) * s);
                        b.Dot(at,s * Z,.017f, Navy,24);
                        b.Dot(at + .00025f * s * Z,s * Z,.010f, Steel,20);
                        b.Dot(at + .0005f * s * Z,s * Z,.0045f, Dark,8);
                    }
                    break;
                case Kind.Trampoline:
                    b.Box(.009f * Y, V(l,.018f,w), Navy,.019f,.003f);
                    b.Box(.026f * Y, V(l,.023f,w), 0x17A67B,.018f,.003f);
                    b.Box((h - .001f) * Y,V(l - .035f,.002f,w - .035f), 0x4ADD8E,.015f,.0008f);
                    b.Dot((h + .00025f) * Y,Y,.045f, 0xE0FFE7,30);
                    b.Dot((h + .0005f) * Y,Y,.039f, 0x4ADD8E,30);
                    b.Dot((h + .0007f) * Y,Y,.009f, 0xE0FFE7,20);
                    foreach (int s in Sides)
                    for (float u = -x + .028f; u < x - .022f; u += .026f)
                    {
                        var a = V(u,h - .00015f, s * (z - .014f));
                        b.Line(a, a + s * .009f * Z,.0035f,Y,Navy);
                    }
                    break;
                case Kind.Conveyor:
                    b.Box(h * .5f * Y,V(l - .024f,h,w), Rubber,.006f,.005f);
                    foreach (int s in Sides)
                    {
                        var a = V((x - .016f) * s,h * .5f,0);
                        b.Disk(a,.016f,w, Amber,.0015f,24,true);
                        foreach (int t in Sides)
                            b.Dot(a + (z + .0005f) * t * Z,t * Z,.007f, Slate,16);
                        b.Box(V(0,.012f,(z - .004f) * s), V(l - .06f,.02f,.009f), Teal,.003f,.001f);
                    }
                    var stripe = new Builder();
                    int count = Mathf.Max(1, Mathf.FloorToInt((l - .062f) / BeltPitch));
                    float sign = p.speed < 0 ? -1 : 1;
                    for (int i = 0; i < count; ++i)
                    {
                        var mid = V((i - (count - 1) * .5f) * BeltPitch,h + .0003f,0);
                        foreach (int s in Sides)
                        {
                            stripe.Line(mid - sign * .012f * X + .035f * s * Z,mid + sign * .012f * X,.008f,Y,Mint);
                            stripe.Line(mid + .066f * s * Z,mid + .098f * s * Z,.005f,Y,Slate);
                        }
                    }
                    stripe.Bake(parent,"Belt marks",cast:false);
                    break;
                case Kind.Ice:
                case Kind.Sand:
                    Coating(b,p);
                    break;
                case Kind.Anchor:
                    b.Box(.013f * Y,V(l,.026f,w), 0x2765DE,.008f,.002f);
                    b.Disk(.029f * Y, .019f,.012f, Navy,.002f);
                    b.Coil(.058f * Y,.026f,.006f, Chrome);
                    foreach (int s in Sides)
                    foreach (int t in Sides)
                        b.Dot(V(.024f * s,.0264f,.024f * t),Y,.004f,Steel);
                    break;
                case Kind.Gate:
                    var frame = new Part.GateFrame(p);
                    float gauge = frame.gauge;
                    for (int i = 0; i < Part.GateFrame.Members; ++i)
                    {
                        frame.Member(i, out var position, out var size);
                        Finish coat = i < 2 ? Rubber : i < 4 ? Nickel : new Finish(Navy);
                        b.Box(position,size,coat,.002f * gauge,.001f * gauge);
                    }
                    // Mark each sensing height on both posts. The clear space
                    // between the emitters contains no collision primitive.
                    var light = new Finish(0xFF3142,.25f,0,170);
                    for (int i = 0; i < Part.GateFrame.Beams; ++i)
                    {
                        var beam = frame.Beam(i) * Y;
                        b.Disk(beam,.00065f * gauge,frame.Clearance,light,0,8,true);
                        foreach (int s in Sides)
                        {
                            var emitter = beam + s * Z * ((w - frame.Foot) * .5f);
                            b.Disk(emitter,.004f * gauge,frame.Foot,Navy,.0004f * gauge,16,true);
                            b.Dot(beam + s * Z * (frame.Clearance * .5f - .00015f),
                                -s * Z,.0025f * gauge,light,16);
                        }
                    }
                    b.Box(Y * h,V(.56f * l,.0006f,.043f * gauge),new Finish(Mint,.38f,0,140),.002f,.0001f);
                    break;
            }
        }

        static void Coating(Builder b, Part p)
        {
            float l = p.Length, w = p.Width, h = p.Height;
            bool ice = p.kind == Kind.Ice;
            b.Box(.5f * h * Y,V(l,h,w), ice ? 0x58B7D7 : 0xBE8141,.010f,.0008f);
            b.Box((h - .00035f) * Y,V(l - .008f,.001f,w - .008f), ice
                ? new Finish(0xA9E9FF,.66f) : new Finish(0xE9BD71,.12f),.008f,.00025f);
            if (ice)
            {
                for (float x = -.5f * l + .056f; x < .5f * l - .05f; x += .11f)
                {
                    var c = V(x, h + .0004f, 0);
                    var d = V(.036f, 0, -.078f);
                    b.Line(c - d,c + d,.013f,Y,0xDEF9FF);
                    b.Line(c - d + .019f * X,c + d + .019f * X,.005f,Y,0xD4FAFF);
                }
            }
            else
            {
                // Local deterministic flecks avoid modifying Unity's simulation RNG.
                var rng = new System.Random(240);
                for (int j = 0; j < l * 245; ++j)
                {
                    var c = V(((float)rng.NextDouble() - .5f) * (l - .032f), h + .0004f,
                        ((float)rng.NextDouble() - .5f) * (w - .032f));
                    b.Dot(c,Y,.0015f + .002f * (float)rng.NextDouble(), j % 3 == 0 ? 0xFFF0C1 : 0xC9964A,5);
                }
            }
        }

        const float BeltPitch = .06f;
        public static void Belt(Transform art, float distance)
        {
            var stripe = art.Find("Belt marks");
            if (stripe != null)
                stripe.localPosition = X * (Mathf.Repeat(distance + BeltPitch * .5f, BeltPitch) - BeltPitch * .5f);
        }
    }
}
