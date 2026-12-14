// One shared Standard material. Mesh data supplies paint, emission and finish.
Shader "Fieldlab/Apparatus"
{
    SubShader
    {
        Tags { "RenderType" = "Opaque" }
        CGPROGRAM
        #pragma target 3.0
        #pragma surface surf Standard vertex:vert addshadow fullforwardshadows

        struct Input
        {
            float4 paint;
            float3 finish;
            float2 plane;
        };

        half3 swatch(half3 rgb)
        {
            #ifndef UNITY_COLORSPACE_GAMMA
            return GammaToLinearSpace(rgb);
            #else
            return rgb;
            #endif
        }

        void vert(inout appdata_full v, out Input o)
        {
            UNITY_INITIALIZE_OUTPUT(Input, o);
            o.paint = float4(swatch(v.color.rgb), v.color.a);
            o.finish = v.texcoord.xyz;
            o.plane = v.vertex.xz;
        }

        // Pixel-filtered grid lines stay legible at a grazing viewing angle.
        float rule(float x, float pitch, float width, float pixel)
        {
            float d = abs(frac(x / pitch + 0.5) - 0.5) * pitch;
            float a = max(0.5 * pixel, 0.5 * width);
            float b = min(0.5 * pixel, 0.5 * width);
            return clamp(a + b - d, 0.0, 2.0 * b) / pixel;
        }

        float scaleTicks(float x, float edge, float pixel)
        {
            return max(rule(x, 0.010, 0.0012, pixel) * step(edge, 0.009),
                   max(rule(x, 0.050, 0.0016, pixel) * step(edge, 0.016),
                       rule(x, 0.100, 0.0022, pixel) * step(edge, 0.024)));
        }

        void surf(Input i, inout SurfaceOutputStandard o)
        {
            half3 color = i.paint.rgb;
            float2 px = max(fwidth(i.plane), 0.000001);
            if (i.finish.z > 0.5)
            {
                float2 p = abs(i.plane);
                float2 edge = p - float2(0.754, 0.370);
                float fine = max(rule(p.x, 0.05, 0.0011, px.x), rule(p.y, 0.05, 0.0011, px.y));
                float main = max(rule(p.x, 0.10, 0.0015, px.x), rule(p.y, 0.10, 0.0015, px.y));
                float ink = max(0.15 * fine, 0.30 * main) * step(max(edge.x, edge.y), 0.0);
                if (edge.y > 0 && edge.x < 0)
                    ink = scaleTicks(p.x, edge.y, px.x);
                if (edge.x > 0 && edge.y < 0)
                    ink = scaleTicks(p.y, edge.x, px.y);
                float border = max(step(abs(edge.y), 0.001) * step(edge.x, 0.001),
                                   step(abs(edge.x), 0.001) * step(edge.y, 0.001));
                color = lerp(color, swatch(half3(0.16, 0.30, 0.40)), max(ink, border));
            }
            o.Albedo = color;
            o.Smoothness = i.finish.x;
            o.Metallic = i.finish.y;
            o.Occlusion = 1.0;
            o.Emission = color * i.paint.a;
            o.Alpha = 1.0;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
