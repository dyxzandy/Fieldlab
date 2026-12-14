using UnityEngine;

namespace Fieldlab
{
    public static partial class LabArt
    {
        const int Violet = 0x805BF2, Lilac = 0xCAB8FF, Red = 0xEF5455, Mint = 0x19BEA8;
        const int Sky = 0x99C8EF, Orange = 0xFD8024, Wood = 0xECB46B, Grain = 0xBC783A;
        static readonly Finish Chrome = new Finish(0xBDDBF0, .76f, .54f);

        sealed partial class Builder
        {
            public void DrumLabel(string text, float y, float radius, int side)
            {
                int start = points.Count;
                Label(text, y * Y, -side * X, Y, .0105f, White);
                for (int i = start; i < points.Count; ++i)
                {
                    float angle = points[i].x / radius;
                    normals[i] = V(Mathf.Sin(angle), 0, side * Mathf.Cos(angle));
                    points[i] = radius * normals[i] + points[i].y * Y;
                }
            }

            // A circular face in an arbitrary plane.
            public void Dot(Vector3 center, Vector3 normal, float radius, Finish coat, int steps = 12)
            {
                Vector3 u = Mathf.Abs(normal.y) > .7f ? X : Y;
                Vector3 v = Vector3.Cross(normal, u).normalized;
                u = Vector3.Cross(v, normal);
                int middle = Vertex(center, normal, coat);
                for (int j = 0; j < steps; ++j)
                {
                    float angle = 2 * Mathf.PI * j / steps;
                    Vertex(center + radius * (Mathf.Cos(angle) * u + Mathf.Sin(angle) * v), normal, coat);
                    Triangle(middle, middle + j + 1, middle + (j + 1) % steps + 1);
                }
            }

            public void Taper(Vector3 from, Vector3 to, float lower, float upper, Finish coat, int steps = 24)
            {
                Vector3 axis = (to - from).normalized;
                var v = Vector3.Cross(Mathf.Abs(axis.y) > .7f ? X : Y, axis).normalized;
                var u = Vector3.Cross(axis, v);
                int start = points.Count;
                for (int j = 0; j < steps; ++j)
                {
                    float a = Mathf.PI * 2 * j / steps;
                    Vector3 unit = Mathf.Cos(a) * u + Mathf.Sin(a) * v;
                    Vector3 normal = (unit * (to - from).magnitude + axis * (lower - upper)).normalized;
                    int i = Vertex(from + unit * lower, normal, coat);
                    Vertex(to + unit * upper, normal, coat);
                    int next = start + 2 * ((j + 1) % steps);
                    Quad(i, i + 1, next + 1, next);
                }
            }

            // A ring is the zero-travel case of a helical wire. Analytical tangents
            // keep the section round and the highlight continuous through each turn.
            public void Coil(Vector3 center, float radius, float wire, Finish coat,
                int turns = 1, float travel = 0, Finish? stripe = null)
            {
                int sections = turns == 1 ? 40 : 14 * turns;
                int sides = turns == 1 ? 12 : 7;
                float step = 2 * Mathf.PI * turns / sections;
                for (int i = 0; i < sections; i++)
                {
                    var finish = stripe.HasValue && i % 10 < 2 ? stripe.Value : coat;
                    int start = points.Count;
                    for (int k = i; k <= i + 1; k++)
                    {
                        float a = k * step;
                        var radial = V(Mathf.Cos(a), Mathf.Sin(a), 0);
                        var tangent = Vector3.Cross(Z, radial) * radius * step + Z * (travel / sections);
                        var across = Vector3.Cross(radial, tangent).normalized;
                        var point = center + radius * radial + Z * ((float)k / sections - .5f) * travel;
                        for (int j = 0; j < sides; ++j)
                        {
                            float t = 2 * Mathf.PI * j / sides;
                            Vector3 normal = radial * Mathf.Cos(t) + across * Mathf.Sin(t);
                            Vertex(point + wire * normal, normal, finish);
                        }
                    }
                    for (int j = 0; j < sides; ++j)
                    {
                        int m = start + j, n = start + (j + 1) % sides;
                        Quad(m, m + sides, n + sides, n);
                    }
                }
            }

            public void Globe(float r, bool marble)
            {
                const int sectors = 36, bands = 20;
                Finish body = marble ? Chrome : new Finish(Orange, .41f);
                Finish contrast = marble ? new Finish(0x5485C1, .57f, .28f) : new Finish(0xFFF0D4);
                for (int i = 0; i < sectors; ++i)
                {
                    int start = points.Count;
                    for (int k = 0; k <= 1; ++k)
                    {
                        float longitude = Mathf.PI * 2 * (i + k) / sectors;
                        var radial = V(Mathf.Cos(longitude), 0, Mathf.Sin(longitude));
                        for (int j = 0; j <= bands; ++j)
                        {
                            float latitude = Mathf.PI * (j / (float)bands - .5f);
                            var normal = j == 0 ? -Y : j == bands ? Y :
                                Mathf.Cos(latitude) * radial + Mathf.Sin(latitude) * Y;
                            bool stripe = marble ? (j == 6 || j == 8) : (j == 10 || i % 9 == 0);
                            Vertex((Y + normal) * r, normal, stripe ? contrast : body);
                        }
                    }
                    for (int j = 0; j < bands; ++j)
                    {
                        int a = start + j, b = a + bands + 1;
                        if (j > 0) Triangle(a, a + 1, b);
                        if (j < bands - 1) Triangle(a + 1, b + 1, b);
                    }
                }
            }
        }
    }
}
