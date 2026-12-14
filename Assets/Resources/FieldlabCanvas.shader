// Analytical metric paper for the virtual view. Only the quad follows the
// camera. Its marks remain fixed in the same coordinates as the experiment.
Shader "Fieldlab/Canvas"
{
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fwdbase nolightmap nodirlightmap nodynlightmap novertexlight
            #include "UnityCG.cginc"
            #include "AutoLight.cginc"

            struct Interpolators
            {
                float4 pos : SV_POSITION;
                float2 local : TEXCOORD0;
                float2 uv : TEXCOORD1;
                SHADOW_COORDS(2)
            };

            Interpolators vert(appdata_base v)
            {
                Interpolators o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.local = mul((float3x3)unity_ObjectToWorld, v.vertex.xyz).xz;
                o.uv = v.vertex.xz;
                TRANSFER_SHADOW(o)
                return o;
            }

            // Filter lines separately on each axis. A row of distant lines
            // fades before becoming too dense to resolve on the screen.
            float2 lineDistance(float2 p, float2 pixel, float pitch)
            {
                return abs(frac(p / pitch + .5) - .5) * pitch / pixel;
            }

            float grid(float2 p, float2 pixel, float pitch)
            {
                float2 coverage = saturate(1 - lineDistance(p,pixel,pitch));
                coverage *= 1 - smoothstep(.055, .15, pixel / pitch);
                return max(coverage.x,coverage.y);
            }

            half4 frag(Interpolators i) : SV_Target
            {
                float2 pixel = max(fwidth(i.local), 0.000001);
                float2 world = i.local + float2(unity_ObjectToWorld._m03, unity_ObjectToWorld._m23);
                // The quad's origin is an integer number of metres. Using
                // local coordinates for tiny ticks avoids precision loss.
                float minor = max(grid(i.local,pixel,.01),grid(i.local,pixel,.05));
                float major = max(grid(i.local,pixel,.1),grid(i.local,pixel,1.0));
                major = max(major,grid(world,pixel,10.0));
                major = max(major,grid(world,pixel,100.0));
                major = max(major,grid(world,pixel,1000.0));

                float2 d = lineDistance(i.local,pixel,.2);
                float crossMark = saturate(1.12 - min(d.x,d.y)) * saturate(3.8 - max(d.x,d.y));
                crossMark *= 1 - smoothstep(.003,.009,max(pixel.x,pixel.y));
                float2 toAxis = abs(world)/pixel;
                float axis = saturate(1.25 - min(toAxis.x,toAxis.y));

                half3 paper = half3(244,247,251) / 255.0;
                half3 ink = half3(210,223,235) / 255.0;
                half3 accent = half3(183,204,226) / 255.0;
                half3 background = half3(231,237,242) / 255.0;
                half3 color = lerp(paper, ink, max(minor*.52, major));
                color = lerp(color, accent, max(crossMark, axis));
                color = lerp(color, background, smoothstep(.12, .28, length(i.uv)));
                half light = SHADOW_ATTENUATION(i);
                color *= lerp(half3(.68,.75,.81), half3(1,1,1), light);
                #ifndef UNITY_COLORSPACE_GAMMA
                    color = GammaToLinearSpace(color);
                #endif
                return half4(color,1);
            }
            ENDCG
        }
    }
    Fallback "Diffuse"
}
