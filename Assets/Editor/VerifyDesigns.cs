using System;
using UnityEditor;
using UnityEngine;

namespace Fieldlab.Editor
{
    // All checks operate on throwaway designs. The open scene is untouched.
    public static class VerifyDesigns
    {
        [MenuItem("Fieldlab/Test experiment layouts")]
        public static void Run()
        {
            Check(Experiment.Names.Length == 19 && Experiment.Questions.Length == Experiment.Names.Length,
                "Every preset should have a classroom question.");
            for (int i = 0; i < Experiment.Names.Length; ++i)
            {
                var e = Experiment.Preset(i);
                if (i == 4) continue; // Blank table
                e.Layout();
                Check(e.Check() == null, Experiment.Names[i] + " must be ready to run.");
                foreach (var p in e.parts)
                {
                    Check(e.Find(p.id) == p, "Equipment IDs must be unique.");
                    Check(!p.Link || (e.Find(p.a) != null && e.Find(p.b) != null),
                        "Both endpoints must exist in " + Experiment.Names[i] + ".");
                }
            }
            var visible=new System.Collections.Generic.HashSet<int>();
            foreach(int n in Experiment.CoreLessons)
                Check(n!=4 && visible.Add(n) && Experiment.Preset(n).Check()==null, "Invalid experiment entry.");
            Check(visible.Count==12,"The mechanics picker should have twelve unique setups.");
            Catalog();
            Placement();
            Connections();
            FrameClearance();
            Lessons();

            var blank = Experiment.Preset(4);
            Check(blank.parts.Count == 0 && blank.Check() != null, "An empty table needs a moving object.");
            var block = blank.Add(Kind.Block, 8, -7);
            blank.Layout();
            Check(!blank.rails && Near(block.x,8) && Near(block.z,-7) && blank.Check()==null,
                "An open canvas supports pieces beyond the original board.");
            block.scale=3;
            block.lift=20;
            blank.Move(block,456,-789);
            Check(Near(block.x,456) && Near(block.z,-789) && Near(block.scale,3) && Near(block.y,20),
                "Long-distance movement, lift and scaling must survive layout.");
            block.scale=1; block.lift=0;
            blank.rails=true;
            blank.Layout();
            Check(block.x + block.SizeX / 2 <= .8f && block.z - block.SizeZ / 2 >= -.43f,
                "Dragging off the table must clamp the whole footprint.");
            blank.Add(Kind.Block, block.x, block.z);
            blank.Layout();
            Check(blank.Check() != null, "A trial must reject overlapping blocks.");

            var overlap = new Experiment();
            overlap.Add(Kind.Ramp, 0, 0);
            overlap.Add(Kind.Block, -.28f, 0);
            overlap.Layout();
            Check(overlap.Check() != null, "A block may not start inside the back of a ramp.");

            var race = Experiment.Preset(1);
            var a = race.Find(1);
            var b = race.Find(2);
            var matA = race.Find(a.support);
            var matB = race.Find(b.support);
            Check(matA != null && matB != null && matA.mu != matB.mu && Near(a.speed, b.speed) &&
                Near(a.y, matA.Height) && Near(b.y, matB.Height),
                "The friction race needs equal release speeds on two different materials.");

            var collision = Experiment.Preset(2);
            Check(collision.Find(1).speed > 0 && collision.Find(2).speed < 0, "Carts should start toward each other.");
            var force = Experiment.Preset(3);
            Check(Near(force.Find(1).force, force.Find(2).force) &&
                Near(force.Find(2).payload, force.Find(3).mass), "Only the second cart should carry a weight.");

            var rampRun = Experiment.Preset(0);
            var cart = rampRun.Find(1);
            var ramp = rampRun.Find(2);
            var mass = rampRun.Find(5);
            rampRun.Move(mass, cart.x, cart.z);
            Check(mass.mount == cart.id && Near(cart.payload, mass.mass), "The weight should attach to the cart.");
            rampRun.Move(ramp, -.5f, .2f);
            Check(cart.support == ramp.id && mass.mount == cart.id && rampRun.Check() == null,
                "Moving the ramp should carry both the cart and its weight.");
            rampRun.Move(mass, .6f, -.25f);
            Check(mass.mount == 0 && Near(cart.payload, 0) && Near(mass.y, 0),
                "Lifting the weight off the cart should restore the unloaded mass.");
            var target = rampRun.Find(4);
            rampRun.Move(mass, target.x, target.z);
            Check(mass.mount == target.id && Near(mass.y, target.Height), "A block must also accept a weight.");

            for (int yaw = 0; yaw < 360; yaw += 90)
            for (int heading = 0; heading < 360; heading += 90)
            foreach (float slope in new[] { 5f, 18f, 30f })
            {
                var setup = new Experiment();
                var incline = setup.Add(Kind.Ramp, 0, 0);
                incline.angle = slope;
                incline.yaw = yaw;
                var trolley = setup.Add(Kind.Cart, 0, 0);
                trolley.yaw = heading;
                var weight = setup.Add(Kind.Mass, 0, 0);
                setup.Layout();
                setup.Layout(); // Repeated editing must leave the same arrangement seated.
                Check(trolley.support == incline.id && Near(trolley.y, incline.Height / 2) &&
                    Near(Mathf.Abs(trolley.pitch), slope) && weight.mount == trolley.id &&
                    setup.Check() == null, $"Unstable layout at ramp {yaw}, cart {heading}, slope {slope}.");
            }
            Debug.Log("Fieldlab layout tests passed for 32 tools, 19 layouts, links, scaling, rotations, free placement and 48 ramp configurations.");
        }

        static void Catalog()
        {
            var types = (Kind[])Enum.GetValues(typeof(Kind));
            Check(types.Length == 32 && Experiment.Limit == 80, "Check catalog size and bench capacity.");
            foreach (Kind kind in types)
            {
                var e = new Experiment();
                var p = e.Add(kind, 0, 0);
                Check(Near(p.scale,1) && Near(p.gravityScale,1), p.Title + " has invalid default scale or gravity.");
                if (p.Link) continue;
                Check(p.Length > 0 && p.Width > 0 && p.Height > 0 && (!p.Moving || p.mass > 0),
                    p.Title + " needs physical dimensions and a valid mass.");
                p.scale = 1.3f;
                p.yaw = 90;
                e.Layout();
                Check(Near(p.SizeX, p.Width*p.scale) && Near(p.SizeZ, p.Length*p.scale),
                    "Projected dimensions should rotate and scale for " + p.Title + ".");
                if (p.Stretch)
                {
                    p.length = .37f;
                    e.Layout();
                    Check(Near(p.Length,.37f), "Length edits should persist for " + p.Title + ".");
                }
            }

            var old = new Experiment { schemaVersion=0, rails=false };
            var item = old.Add(Kind.Cart,0,0);
            item.gravityScale = item.scale = item.bounce = 0;
            old.Layout();
            Check(old.rails && Near(item.gravityScale,1) && Near(item.scale,1) && item.bounce < 0,
                "Legacy saves must retain Earth gravity, the rails and normal size.");
            item.gravityScale = 0;
            old.rails = false;
            old.Layout();
            Check(!old.rails && Near(item.gravityScale,0), "Preserve intentionally disabled gravity and rails.");
        }

        static void Placement()
        {
            var e = new Experiment();
            var baseBlock = e.Add(Kind.Block,0,0);
            baseBlock.scale = 1.5f;
            var top = e.Add(Kind.Block,0,0);
            top.free = true;
            top.lift = baseBlock.Height * baseBlock.scale;
            e.Layout();
            Check(Near(top.y,top.lift) && top.support == 0 && e.Check() == null,
                "A block should rest on a larger block when stacked manually.");
            top.lift -= .01f;
            e.Layout();
            Check(e.Check()!=null && Near(top.x,0) && Near(top.z,0),
                "Report a vertical overlap without moving either body sideways.");

            // These parallel bars have overlapping axis-aligned bounds but a
            // clear gap perpendicular to their long axes.
            var diagonal = new Experiment();
            var plank = diagonal.Add(Kind.Plank,0,0);
            var neighbor = diagonal.Add(Kind.Plank,.09f,.09f);
            plank.yaw = neighbor.yaw = 45;
            diagonal.Layout();
            Check(diagonal.Check() == null, "Parallel diagonal equipment can have overlapping bounding rectangles.");
            diagonal.Move(neighbor,.04f,.04f);
            Check(diagonal.Check() != null, "Parallel parts must not intersect.");
            diagonal.Remove(neighbor);
            plank.roll = 25; plank.tilt = -30; plank.yaw = 137; plank.scale = 1.35f;
            diagonal.Layout();
            float bottom = float.PositiveInfinity;
            foreach (int x in new[]{-1,1})
            foreach (int y in new[]{0,1})
            foreach (int z in new[]{-1,1})
            {
                Vector3 corner = new Vector3(x*plank.Length/2,y*plank.Height,z*plank.Width/2);
                bottom = Mathf.Min(bottom, (plank.Position + plank.Rotation * corner * plank.scale).y);
            }
            Check(Near(bottom,0), "The lowest rotated corner should touch the bench.");

            var opening = new Experiment();
            opening.Add(Kind.Hoop,0,0);
            var marble = opening.Add(Kind.Marble,0,0);
            marble.free = true;
            marble.lift = .0665f;
            opening.Layout();
            Check(opening.Check() == null, "The center of a hoop should be open.");
            opening.Move(marble,.075f,0);
            Check(opening.Check() != null, "The rim of a hoop should be solid.");

            var stairs = new Experiment();
            var steps = stairs.Add(Kind.Steps,0,0);
            var tread = stairs.Add(Kind.Marble,0,0);
            tread.free = true;
            for (int i=0; i<4; i++)
            {
                tread.lift = steps.Height * (4-i) * .25f;
                stairs.Move(tread,steps.Length * ((i+.5f)*.25f-.5f),0);
                Check(stairs.Check()==null, "Allow a marble to rest on tread " + (i+1) + ".");
                tread.lift -= .005f;
                stairs.Layout();
                Check(stairs.Check()!=null, "Reject intersections with individual stair treads.");
            }
            var overhang = new Experiment { rails=false };
            var beam = overhang.Add(Kind.Beam,.74f,0);
            beam.free = true;
            overhang.Layout();
            Check(Near(beam.x,.74f) && overhang.Check()==null, "Allow overhanging equipment with open edges.");
            overhang.rails = true;
            Check(overhang.Check()!=null, "An overhang should conflict with closed rails.");

            foreach (var type in new[]{Kind.Mat, Kind.Ice, Kind.Sand, Kind.Platform, Kind.Trampoline, Kind.Conveyor})
            {
                var deck = new Experiment();
                var s = deck.Add(type,0,0);
                s.scale = 1.2f; s.lift = .08f;
                var box = deck.Add(Kind.Block,.085f,0);
                deck.Layout();
                Check(box.support == s.id && Near(box.y,s.lift + s.Height*s.scale), "Check surface height on " + s.Title);
                s.yaw = 90;
                deck.Layout(s.id);
                Check(Near(box.z,-.085f) && Near(box.x,0) && box.yaw == 90,
                    "Rotating a surface should carry the load in its local frame.");
                box.free = true; box.lift = .45f;
                deck.Layout();
                deck.Move(s,.36f,0);
                Check(box.support == 0 && Near(box.y,.45f) && Near(box.x,0), "Free placement should detach from supports.");
            }
        }

        static void Connections()
        {
            foreach (var type in new[]{ Kind.Spring, Kind.Rope, Kind.Rod, Kind.Hinge })
            {
                var e = new Experiment();
                var ball = e.Add(Kind.Ball,-.16f,0);
                var anchor = e.Add(Kind.Anchor,.16f,0);
                anchor.lift = .35f;
                var joint = e.AddLink(type,ball.id,anchor.id);
                float rest = Vector3.Distance(ball.Center,anchor.Center);
                Check(joint != null && Near(joint.length,rest), "A link should start at the actual center distance.");
                Check(e.AddLink(type,ball.id,anchor.id) == null, "A duplicate link must be rejected.");
                e.Move(ball,-.31f,0);
                Check(Near(joint.length,rest), "Repositioning a body must preserve link length.");
                ball.locked = true;
                Check(e.Check()!=null, "Two fixed endpoints cannot drive a trial.");
                ball.locked = false;
                e.Remove(anchor);
                Check(e.parts.Count==1 && e.Find(joint.id)==null, "Deleting a target should also remove its connectors.");
            }

            var lab = new Experiment();
            var moving = lab.Add(Kind.Ball,0,0);
            var gate = lab.Add(Kind.Gate,0,0);
            var post = lab.Add(Kind.Post,.42f,0);
            var wall = lab.Add(Kind.Wall,-.42f,0);
            Check(lab.AddLink(Kind.Spring,moving.id,gate.id) == null &&
                lab.AddLink(Kind.Rope,moving.id,moving.id) == null &&
                lab.AddLink(Kind.Rod,wall.id,post.id) == null &&
                lab.AddLink(Kind.Hinge,moving.id,999) == null,
                "Reject invalid targets, self-links, two fixed endpoints and missing IDs.");
            Check(lab.Check()==null, "A photogate should not obstruct a moving body.");
        }

        static void FrameClearance()
        {
            foreach (float factor in new[]{.5f,1f,2f})
            foreach (int yaw in new[]{0,33,90})
            {
                var e = Experiment.Preset(4);
                var probe = e.Add(Kind.Ball,0,0);
                probe.length = .05f;
                probe.scale = factor * .5f;
                probe.free = true;
                var gate = e.Add(Kind.Gate,0,0);
                gate.scale = factor;
                gate.yaw = yaw;
                void Probe(float y,float z,bool clear)
                {
                    var at = gate.Rotation * new Vector3(0,y,z) * factor;
                    probe.lift = at.y;
                    e.Move(probe,at.x,at.z);
                    Check((e.Check()==null)==clear,"Unexpected gate clearance at "+at+" with yaw "+yaw);
                }
                Probe(.04f,0,true);
                Probe(.04f,.1245f,false);       // post
                Probe(0,-.1245f,false);         // foot
                Probe(.197f,0,false);           // bridge
                Probe(.24f,0,true);             // above bridge
                gate.width = .52f;
                Probe(.04f,.1245f,true);        // widened span
                gate.height = .34f;
                Probe(.197f,0,true);            // taller opening
            }

            var table = Experiment.Preset(4);
            var platform = table.Add(Kind.Platform,0,0);
            var puck = table.Add(Kind.Puck,0,0);
            puck.free = true;
            table.Layout();
            Check(table.Check()==null,"The platform should allow a low puck underneath.");
            table.Move(puck,platform.Length*.5f-.024f,platform.Width*.5f-.023f);
            Check(table.Check()!=null,"The platform supports must be solid.");
            puck.lift=.028f;
            table.Move(puck,0,0);
            Check(table.Check()!=null,"The deck must be solid above the legs.");
        }

        static void Lessons()
        {
            var wave = Experiment.Preset(5);
            Check(wave.parts.Count == 12 && wave.Find(1).spinZ < 0 && wave.Find(1).tilt < 0,
                "Start the first tile rotating toward its neighbors.");
            var drop = Experiment.Preset(6);
            Check(Near(drop.Find(1).y,drop.Find(3).y) && drop.Find(1).bounce < drop.Find(3).bounce,
                "Bounce comparisons require equal release heights and different restitution.");
            var oscillator = Experiment.Preset(7);
            Check(oscillator.Find(4).length < Vector3.Distance(oscillator.Find(1).Center,oscillator.Find(3).Center),
                "The spring should start under tension.");
            var lever = Experiment.Preset(9);
            lever.Remove(lever.Find(5));
            Check(lever.Check()!=null, "Only a hinged pair may share the pivot volume.");
            var conveyor = Experiment.Preset(10);
            Check(conveyor.Find(1).support == 2 && conveyor.Find(2).speed > 0 && conveyor.Find(3).kind == Kind.Gate,
                "The crate should start on a moving belt and cross the gate.");
            var roll = Experiment.Preset(11);
            Check(roll.Find(1).support == 3 && roll.Find(2).support == 4 && Near(roll.Find(1).y,roll.Find(2).y),
                "Wheel and ball should start on separate inclines at equal track height.");
        }

        static bool Near(float a, float b) => Mathf.Abs(a - b) < .0001f;

        static void Check(bool passed, string message)
        {
            if (!passed) throw new InvalidOperationException("Fieldlab layout test failed. " + message);
        }
    }
}
