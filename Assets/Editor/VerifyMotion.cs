using System;
using UnityEditor;
using UnityEngine;

namespace Fieldlab.Editor
{
    // Exercise Unity's native backend synchronously in an otherwise idle scene.
    public static class VerifyMotion
    {
        [MenuItem("Fieldlab/Test motion in Play mode")]
        public static void Run()
        {
            var lab = UnityEngine.Object.FindObjectOfType<Classroom>();
            if (!Application.isPlaying || !lab || lab.bench==null || lab.circuits || !lab.Editing || lab.ar.IsPlacing)
            {
                Debug.LogWarning("Open Classroom, press Play and leave Mechanics in design mode.");
                return;
            }
            Experiment saved=lab.experiment;
            Part selection=lab.selected;
            var bench=lab.bench;
            var gravity=Physics.gravity;
            try
            {
                void Simulate(Experiment e,int count)
                {
                    bench.Build(e,null);
                    Check(e.Check()==null, e.Check());
                    bench.Begin(e);
                    for(int i=0;i<count;i++) bench.Advance();
                    bench.Animate();
                }

                var race=Experiment.Preset(1);
                Simulate(race,225);
                float smooth=bench.Read(race.Find(1)).distance;
                float rough=bench.Read(race.Find(2)).distance;
                Check(smooth>rough+.05f && rough>.025f,"Check surface friction and release velocities.");

                var incline=Experiment.Preset(0);
                Simulate(incline,72);
                Check(bench.Read(incline.Find(1)).speed>.2f,"The cart should accelerate down the incline.");
                Check(bench.Readings(incline.Find(1)).Count==25,"Check the 60 Hz data sampler.");

                var loads=Experiment.Preset(3);
                Simulate(loads,90);
                Check(bench.Read(loads.Find(1)).speed>bench.Read(loads.Find(2)).speed+.05f,
                    "Under equal forces the lighter cart should accelerate faster.");

                var bounce=Experiment.Preset(6);
                Simulate(bounce,81);
                Check(bench.Read(bounce.Find(3)).position.y>bench.Read(bounce.Find(1)).position.y+.07f,
                    "The highest-restitution ball should rise higher after impact.");

                var oscillator=Experiment.Preset(7);
                Simulate(oscillator,36);
                Check(bench.Read(oscillator.Find(1)).velocity.x<-.25f,"The stretched spring should pull toward the anchor.");

                var pendulum=Experiment.Preset(8);
                Simulate(pendulum,45);
                var rod=pendulum.parts.Find(p=>p.kind==Kind.Rod);
                Check(Mathf.Abs(bench.Separation(rod)-rod.length)<.003f &&
                    bench.Read(pendulum.Find(1)).position.y<pendulum.Find(1).Center.y-.04f,
                    "The pendulum should swing down without changing rod length.");

                var lever=Experiment.Preset(9);
                Simulate(lever,18);
                var beam=bench.Read(lever.Find(1));
                Check(Vector3.Distance(beam.position,lever.Find(1).Center)<.01f &&
                    Mathf.Abs(beam.angularVelocity.z)>.05f,"The hinged beam should rotate about its fixed center.");

                var line=Experiment.Preset(10);
                Simulate(line,288);
                var gate=line.parts.Find(p=>p.kind==Kind.Gate);
                Check(gate.gateCount==1 && gate.gateTime>0 && gate.gateTime<=bench.time && gate.gateSpeed>.1f,
                    "Check conveyor contact direction and the photogate crossing.");

                // Hit each physical member in zero gravity, then pass through
                // the opening. Timing belongs to the interpolated centre.
                void TestGate(float y,float z,bool rebound,int count)
                {
                    var e=Experiment.Preset(4);
                    e.gravity=0;
                    var sensor=e.Add(Kind.Gate,0,0);
                    var ball=e.Add(Kind.Ball,-.15f,z);
                    ball.length=.05f; ball.scale=.25f;
                    ball.speed=2; ball.lift=y-.00625f;
                    Simulate(e,26);
                    Check(sensor.gateCount==count,"Unexpected optical count.");
                    Check((bench.Read(ball).velocity.x<0)==rebound,"Check photogate frame collision.");
                    if (count!=0) Check(Mathf.Abs(sensor.gateTime-.075f)<.002f &&
                        Mathf.Abs(sensor.gateSpeed-2f)<.01f,"Check gate crossing time and speed.");
                }
                TestGate(.007f,.1245f,true,0);
                TestGate(.05f,-.1245f,true,0);
                TestGate(.221f,0,true,0);
                TestGate(.05f,0,false,1);
                TestGate(.074f,0,false,0); // small sphere between two beams

                var rolling=Experiment.Preset(11);
                Simulate(rolling,54);
                Check(Mathf.Abs(bench.Read(rolling.Find(1)).angularVelocity.z)>1 &&
                    Mathf.Abs(bench.Read(rolling.Find(2)).angularVelocity.z)>1,
                    "Both the wheel and the ball should roll down their slopes.");

                var tether=new Experiment { gravity=0 };
                var bob=tether.Add(Kind.Ball,.10f,0);
                bob.speed=1; bob.lift=.20f;
                var post=tether.Add(Kind.Anchor,-.20f,0);
                post.lift=.205f;
                var rope=tether.AddLink(Kind.Rope,bob.id,post.id);
                rope.length=.45f;
                Simulate(tether,12);
                Check(bench.Read(bob).velocity.x>.95f && bench.Separation(rope)<rope.length,
                    "A slack rope should exert no tension.");
                for(int i=0;i<36;i++) bench.Advance();
                Check(Mathf.Abs(bench.Separation(rope)-rope.length)<.003f &&
                    Mathf.Abs(bench.Read(bob).velocity.x)<.02f,"A taut rope should arrest outward motion.");

                var freedom=new Experiment { gravity=4, gravityX=1, gravityZ=2 };
                var mass=freedom.Add(Kind.Block,0,0);
                mass.lift=.4f; mass.gravityScale=.5f;
                mass.locks=1; mass.speed=1; mass.sideSpeed=.1f;
                mass.spinY=90; mass.upForce=mass.mass;
                Simulate(freedom,36);
                var data=bench.Read(mass);
                Check(Mathf.Abs(data.velocity.x)<.01f && Mathf.Abs(data.velocity.y+.2f)<.02f &&
                    Mathf.Abs(data.velocity.z-.3f)<.02f && data.angularVelocity.y>1.4f,
                    "Check axis constraints, vector gravity, spin and vertical force.");

                var edge=new Experiment { rails=false, friction=0 };
                var far=edge.Add(Kind.Ball,16,-12);
                far.speed=1;
                Simulate(edge,240);
                var traveled=bench.Read(far);
                Check(!bench.OutOfBounds && traveled.position.x>17 && Mathf.Abs(traveled.position.y-.05f)<.005f,
                    "The open floor must support a rolling body beyond the original tabletop.");
                Debug.Log($"Fieldlab motion checks passed. Friction distances were {smooth:F3} m and {rough:F3} m. " +
                    $"The gate read {gate.gateSpeed:F3} m/s after {gate.gateTime:F3} s.");
            }
            finally
            {
                Physics.gravity=gravity;
                lab.experiment=saved;
                lab.selected=selection;
                lab.ResetTrial();
            }
        }

        static void Check(bool ok,string reason)
        {
            if(!ok) throw new InvalidOperationException("Fieldlab motion check failed. "+reason);
        }
    }
}
