using System;
using UnityEditor;
using UnityEngine;

namespace Fieldlab.Editor
{
    public static class VerifyMagnetism
    {
        [MenuItem("Fieldlab/Test magnetism")]
        public static void Run()
        {
            void Check(bool ok,string label)
            {
                if(!ok) throw new InvalidOperationException("Magnetic field check failed for "+label+".");
            }
            void Near(Vector2 a,Vector2 b,string label) => Check((a-b).magnitude<.0001f,label);
            var m=new MagneticField();
            Vector2 x=Vector2.right,y=Vector2.up;
            var bar=m.sources[0];
            var axial=m.At(.3f*x);
            Check(axial.x>0 && axial.y==0 && m.At(.2f*y).x<0,"north, south and equator");
            Near(axial,m.At(-.3f*x),"axial symmetry");
            bar.degrees=90;
            Near(m.At(.3f*y),axial.x*y,"quarter rotation");
            bar.strength*=2;
            Near(m.At(.3f*y),2*axial.x*y,"linear pole strength");
            m.Reset(1);
            Check(m.At(m.probe).x>0,"opposing poles");
            m.sources[1].Reverse();
            Near(m.At(m.probe),Vector2.zero,"like poles cancel at midpoint");
            m.Reset(2);
            Near(m.At(m.probe),Vector2.zero,"like poles preset");
            Check(!MagneticField.Direction(m.At(m.probe)).HasValue,"no direction at a null");
            m.Reset(4);
            Check(m.sources.Count==0,"blank field preset");
            m.Reset(3);
            var wire=m.sources[0];
            Near(m.At(.2f*x),5*y,"right hand rule");
            Check(Mathf.Abs((MagneticField.Direction(m.At(.2f*x))??0)-90)<.001f,"wire direction");
            Near(m.At(.1f*y),-10*x,"inverse distance");
            Near(m.At(default),Vector2.zero,"wire center");
            float r=MagneticField.WireRadius;
            Near(m.At(r*x),(1/r)*y,"surface continuity");
            Near(m.At(.5f*r*x),(.5f/r)*y,"uniform current density");
            wire.Reverse();
            Near(m.At(.2f*x),-5*y,"reversed current");
            m.Add(false);
            var p=new Vector2(.14f,-.03f);
            Near(m.At(p),wire.At(p)+m.sources[1].At(p),"superposition");
            foreach(bool vertical in new[]{false,true})
            {
                m.vertical=vertical;
                m.probe=p;
                Check(m.SweepCsv().ToString().Trim().Split('\n').Length==MagneticField.Intervals+2,"scan rows");
                Near(m.SampleAt(0),vertical?new Vector2(p.x,-.3f):new Vector2(-.6f,p.y),"scan start");
                Near(m.SampleAt(MagneticField.Intervals),vertical?new Vector2(p.x,.3f):new Vector2(.6f,p.y),"scan end");
                for(int i=0;i<=MagneticField.Intervals;i++)
                {
                    var b=m.At(m.SampleAt(i));
                    Check(!float.IsNaN(b.x+b.y) && !float.IsInfinity(b.x+b.y),"finite field");
                }
            }
            Debug.Log("Fieldlab magnetism checks passed.");
        }
    }
}
