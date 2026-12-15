using System.Collections.Generic;
using Unity.Collections;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Fieldlab
{
    // One Unity metre per metre of tabletop. Physics owns the running poses.
    // Editing a design never writes a simulated pose back into its Part.
    public sealed class Bench
    {
        public const float Step = 1f / 180;
        public readonly Transform table;
        public float time { get; private set; }
        public bool OutOfBounds { get; private set; }

        int steps;
        readonly PhysicMaterial floorMaterial = Surface(0, 0);
        readonly PhysicMaterial railMaterial = Surface(.03f, 0);
        readonly List<BoxCollider> stops = new List<BoxCollider>();
        readonly Dictionary<int, Piece> objects = new Dictionary<int, Piece>();
        readonly Dictionary<Collider, Piece> hitMap = new Dictionary<Collider, Piece>();
        readonly List<Piece> live = new List<Piece>();
        readonly List<Piece> links = new List<Piece>();
        readonly List<Piece> gates = new List<Piece>();
        readonly List<Piece> belts = new List<Piece>();
        readonly List<Piece> tracked = new List<Piece>();
        readonly Dictionary<int, BeltContact> beltContacts = new Dictionary<int, BeltContact>();
        readonly Transform board, canvas;
        readonly BoxCollider floor;
        // Leave room for bodies to travel beyond the outermost editable position.
        // A single static collider avoids seams or impulses when the view moves.
        const float FloorRadius = Experiment.CanvasLimit + 2000f;
        Transform marker;
        Experiment design;
        Part selected;
        bool subscribed, rails, augmented;

        sealed class Piece
        {
            public Transform root, art;
            public PhysicMaterial material;
            public Mesh mesh;
            public Part part;
            public Collider[] colliders;
            public Rigidbody body;
            public float roll, distance, peak;
            public Vector3 previous, previousCenter, previousVelocity;
            public Quaternion previousRotation;
            public Piece a, b, load;
            public float rest;
            public readonly List<Sample> samples = new List<Sample>();

            // Centre of the shape, independent of its mass distribution. Rigidbody
            // poses are available immediately, even between manual solver steps.
            public Vector3 Center => body
                ? body.position + body.rotation * (Vector3.up * (part.Height * part.scale * .5f))
                : root.TransformPoint(Vector3.up * (part.Height * .5f));
        }

        public struct Sample
        {
            public float time, speed, distance, energy, mass;
            public Vector3 position, velocity, angularVelocity, acceleration, appliedForce, impulse;
            public float weight, potential;
            public Vector3 NetForce => mass*acceleration;
            public Vector3 Momentum => mass*velocity;
            public float Power => Vector3.Dot(appliedForce,velocity);
            internal int step;

            // The finite difference is an interval average. Use simulation ticks
            // to avoid amplifying roundoff in long trials. There is no value at t=0.
            internal void Measure(List<Sample> history)
            {
                if(history.Count==0)
                {
                    acceleration=new Vector3(float.NaN,float.NaN,float.NaN);
                    return;
                }
                var last=history[history.Count-1];
                acceleration=step>last.step ? (velocity-last.velocity)/((step-last.step)*Step) : last.acceleration;
                impulse=mass*(velocity-history[0].velocity);
            }
        }

        struct BeltContact
        {
            public Vector3 velocity, up, center;
        }

        static Transform Child(Transform parent, string name)
        {
            var t = new GameObject(name).transform;
            t.SetParent(parent, false);
            return t;
        }

        static PhysicMaterial Surface(float mu, float e) => new PhysicMaterial
        {
            dynamicFriction = mu, staticFriction = mu, bounciness = e,
            frictionCombine = PhysicMaterialCombine.Multiply,
            bounceCombine = PhysicMaterialCombine.Maximum
        };

        static BoxCollider Box(Transform t, Vector3 center, Vector3 size, PhysicMaterial m)
        {
            var b = t.gameObject.AddComponent<BoxCollider>();
            b.center = center;
            b.size = size;
            b.sharedMaterial = m;
            return b;
        }

        static void Sphere(Transform t, Vector3 center, float radius, PhysicMaterial m)
        {
            var c = t.gameObject.AddComponent<SphereCollider>();
            c.center = center;
            c.radius = radius;
            c.sharedMaterial = m;
        }

        public Bench()
        {
            table = Child(null, "Experiment table");
            table.gameObject.layer = 2; // Ignore Raycast, including the edge stops.
            Physics.defaultContactOffset = .0007f;
            Physics.bounceThreshold = .04f;
            Physics.simulationMode = SimulationMode.Script;
            board = Child(table, "Workbench");
            rails = true;
            LabArt.Table(board, rails);
            floor = Box(table, new Vector3(0,-.025f,0), new Vector3(1.60f,.05f,.86f), floorMaterial);
            canvas = LabArt.CanvasFloor(table);
            canvas.gameObject.SetActive(false);
            foreach (int sign in new[]{-1,1})
            {
                stops.Add(Box(table, new Vector3(sign*.81f,.32f,0), new Vector3(.02f,.74f,.90f), railMaterial));
                stops.Add(Box(table, new Vector3(0,.32f,sign*.44f), new Vector3(1.64f,.74f,.02f), railMaterial));
            }
        }

        void RefreshRails()
        {
            if (rails == design.rails) return;
            rails = design.rails;
            floor.size = rails ? new Vector3(1.60f,.05f,.86f) : new Vector3(2*FloorRadius,1,2*FloorRadius);
            floor.center = Vector3.down * (floor.size.y * .5f);
            foreach (var stop in stops) stop.enabled = rails;
            LabArt.Rails(board, rails);
            RefreshFloorArt();
        }

        void RefreshFloorArt()
        {
            // Never cover the camera feed in AR. The virtual contact surface
            // stays at the same height even outside the visible tabletop.
            board.gameObject.SetActive(rails || augmented);
            canvas.gameObject.SetActive(!rails && !augmented);
        }

        public void UpdateFloor(Vector3 target, float span, bool isAR)
        {
            if (augmented != isAR)
            {
                augmented = isAR;
                RefreshFloorArt();
            }
            // The AR placement outline frames the chosen region of an open
            // experiment. Fixed edge stops always belong at the lab origin.
            board.localPosition = augmented && !rails ? new Vector3(target.x,0,target.z) : Vector3.zero;
            if (rails || augmented) return;
            // Move only the artwork. A multiple of 1 m preserves the fine
            // grid phase. The shader also accounts for coarse grid offsets.
            canvas.localPosition = new Vector3(Mathf.Round(target.x),0,Mathf.Round(target.z));
            // span = height at the focus plane. The quad covers the virtual
            // camera's far clip even with the camera at a grazing angle.
            float side = Mathf.Max(24, 36*span);
            canvas.localScale = new Vector3(side,1,side);
        }

        // Both the incline and the symmetric fulcrum are triangular prisms.
        static Mesh Wedge(Part p)
        {
            float l=p.Length/2, w=p.Width/2, h=p.Height;
            float peak=p.kind==Kind.Wedge ? 0 : -l;
            var mesh = new Mesh { name = "Incline" };
            mesh.vertices = new[] {
                new Vector3(-l,0,-w),new Vector3(l,0,-w),new Vector3(peak,h,-w),
                new Vector3(-l,0,w),new Vector3(l,0,w),new Vector3(peak,h,w)
            };
            mesh.triangles = new[]{0,2,1, 3,4,5, 0,1,4, 4,3,0, 0,3,5, 5,2,0, 1,2,5, 5,4,1};
            mesh.RecalculateBounds();
            return mesh;
        }

        // A flat-ended convex drum. The wheel's axle is local Z. Other drums
        // stand on Y. A cone has a small flat cap instead of a singular tip.
        static Mesh Drum(Part p)
        {
            bool wheel = p.kind==Kind.Wheel;
            return DrumHull(wheel ? Vector3.forward : Vector3.up, Vector3.up * (p.Height*.5f),
                p.Length*.5f, wheel ? p.Width : p.Height,p.kind==Kind.Cone ? .10f : 1f);
        }

        static Mesh DrumHull(Vector3 axis,Vector3 center,float radius,float length,float taper)
        {
            const int n=32;
            var verts = new Vector3[2*n];
            var triangles = new List<int>(12*n);
            var half = axis * (length * .5f);
            for (int i=0; i<n; i++)
            {
                var radial = Quaternion.AngleAxis(360f*i/n,axis) * Vector3.right * radius;
                verts[i] = center - half + radial;
                verts[i+n] = center + half + radial * taper;
                int j=(i+1)%n;
                triangles.AddRange(new[]{i,j,n+j,i,n+j,n+i});
                if (i>0 && i<n-1) triangles.AddRange(new[]{0,j,i,n,n+i,n+j});
            }
            var mesh = new Mesh { name = "Drum hull", vertices=verts };
            mesh.SetTriangles(triangles,0);
            return mesh;
        }

        // One shared unit hull per assembly. Each cylinder is sized before
        // rotation, so changing track width cannot change the wheel radius.
        static void DrumMember(Piece obj, Vector3 at, float radius, float length, bool axle)
        {
            if (!obj.mesh) obj.mesh = DrumHull(Vector3.up,Vector3.zero,1,1,1);
            var member = Child(obj.root, axle ? "Running gear" : "Support");
            member.localPosition = at;
            member.localScale = new Vector3(radius,length,radius);
            if (axle) member.localRotation = Quaternion.Euler(90,0,0);
            var hull = member.gameObject.AddComponent<MeshCollider>();
            hull.convex = true;
            hull.sharedMesh = obj.mesh;
            hull.sharedMaterial = obj.material;
        }

        static void Shape(Piece obj)
        {
            var t=obj.root;
            var p=obj.part;
            float l=p.Length,w=p.Width,h=p.Height;
            var mid=Vector3.up*(h*.5f);
            float grip=p.kind==Kind.Cart ? .12f : p.kind==Kind.Puck ? .25f : 1f;
            var m=obj.material=Surface(p.Moving ? grip : p.mu,0);
            switch (p.kind)
            {
                case Kind.Cart:
                    float bottom=p.ChassisBottom, radius=p.WheelRadius;
                    Box(t,Vector3.up*((h+bottom)*.5f),new Vector3(l,h-bottom,w),m);
                    foreach (float x in new[]{-p.AxleOffset,p.AxleOffset})
                    {
                        foreach (float z in new[]{-p.Track,p.Track})
                            DrumMember(obj,new Vector3(x,radius,z),radius,p.TyreWidth,true);
                        DrumMember(obj,new Vector3(x,radius,0),radius*.14f,w-2*p.TyreWidth,true);
                    }
                    break;
                case Kind.Platform:
                    var platform = new Part.PlatformFrame(p);
                    for (int i = 0; i < Part.PlatformFrame.Members; ++i)
                    {
                        if (platform.Member(i,out var at,out var size)==Kind.Block) Box(t,at,size,m);
                        else DrumMember(obj,at,size.x*.5f,size.y,false);
                    }
                    break;
                case Kind.Ball:
                case Kind.Marble:
                    Sphere(t,mid,l*.5f,m);
                    break;
                case Kind.Cylinder:
                case Kind.Puck:
                case Kind.Wheel:
                case Kind.Cone:
                case Kind.Post:
                case Kind.Mass:
                case Kind.Ramp:
                case Kind.Wedge:
                    if(p.kind==Kind.Ramp && h<.0001f)
                    {
                        // A zero-gradient surface cannot be cooked as a convex hull.
                        Box(t,Vector3.down*.0005f,new Vector3(l,.001f,w),m);
                        break;
                    }
                    obj.mesh = p.kind==Kind.Ramp || p.kind==Kind.Wedge ? Wedge(p) : Drum(p);
                    var hull=t.gameObject.AddComponent<MeshCollider>();
                    hull.convex=true;
                    hull.sharedMesh=obj.mesh;
                    hull.sharedMaterial=m;
                    break;
                case Kind.Hoop:
                    // The center is physically empty. Small objects pass through.
                    const int n=24;
                    float r=l*.5f, band=.012f*(l/.185f);
                    for(int i=0;i<n;i++)
                    {
                        var segment=Child(t,"Rim");
                        segment.localRotation=Quaternion.AngleAxis(360f*i/n,Vector3.forward);
                        segment.localPosition=mid + segment.localRotation*Vector3.up*(r-band*.5f);
                        Box(segment,Vector3.zero,new Vector3(2f*r*Mathf.Tan(Mathf.PI/n),band,w),m);
                    }
                    break;
                case Kind.Steps:
                    for(int i=0;i<4;i++)
                    {
                        float sh=h*(4-i)*.25f;
                        Box(t,new Vector3(l*((i+.5f)*.25f-.5f),sh*.5f,0),new Vector3(l*.25f,sh,w),m);
                    }
                    break;
                case Kind.Gate:
                    var frame = new Part.GateFrame(p);
                    for (int i = 0; i < Part.GateFrame.Members; ++i)
                    {
                        frame.Member(i, out var position, out var size);
                        Box(t,position,size,m);
                    }
                    break;
                default:
                    Box(t,mid,new Vector3(l,h,w),m);
                    break;
            }
        }

        void Add(Part p)
        {
            var obj=new Piece { part=p, root=Child(table,p.Title) };
            objects.Add(p.id,obj);
            if (p.Link) { links.Add(obj); return; }
            Shape(obj);
            obj.colliders=obj.root.GetComponentsInChildren<Collider>(true);
            foreach(var c in obj.colliders) hitMap.Add(c,obj);
            if(p.kind==Kind.Gate) gates.Add(obj);
            if(p.kind==Kind.Conveyor) belts.Add(obj);
            obj.art=Child(obj.root,"Model");
            LabArt.Item(obj.art,p);
        }

        static void Remove(Piece obj)
        {
            if (obj.root)
            {
                obj.root.gameObject.SetActive(false);
                Object.Destroy(obj.root.gameObject);
            }
            if(obj.material) Object.Destroy(obj.material);
            if(obj.mesh) Object.Destroy(obj.mesh);
        }

        public void Build(Experiment e, Part selection)
        {
            StopBelts();
            design=e;
            time=steps=0;
            OutOfBounds=false;
            selected=null;
            marker=null;
            live.Clear(); tracked.Clear(); hitMap.Clear();
            gates.Clear(); belts.Clear(); links.Clear();
            foreach (var piece in objects.Values) Remove(piece);
            objects.Clear();
            e.Layout();
            foreach(Part part in e.parts)
            {
                if(part.kind==Kind.Gate) { part.gateSpeed=part.gateTime=0; part.gateCount=0; }
                Add(part);
            }
            Arrange();
            Select(selection);
        }

        public void Rebuild(Part part)
        {
            var old=objects[part.id];
            if(old.colliders!=null) foreach(var c in old.colliders) hitMap.Remove(c);
            links.Remove(old); gates.Remove(old); belts.Remove(old);
            Remove(old);
            objects.Remove(part.id);
            Add(part);
            Arrange();
            Select(part);
        }

        public void Arrange()
        {
            RefreshRails();
            foreach (var obj in objects.Values)
            {
                var p=obj.part;
                if(p.Link) continue;
                obj.root.localPosition=p.Position;
                obj.root.localRotation=p.Rotation;
                obj.root.localScale=Vector3.one*p.scale;
                obj.load=null;
            }
            foreach(var obj in objects.Values)
                if(obj.part.mount!=0 && objects.TryGetValue(obj.part.mount,out var host)) host.load=obj;
            foreach(var link in links)
            {
                objects.TryGetValue(link.part.a,out link.a);
                objects.TryGetValue(link.part.b,out link.b);
            }
            Physics.SyncTransforms();
            DrawLinks();
            Arrow();
        }

        void DrawLinks()
        {
            foreach(var link in links)
            {
                if(link.a==null || link.b==null) continue;
                LabArt.Link(link.root,link.part,
                    table.InverseTransformPoint(link.a.Center), table.InverseTransformPoint(link.b.Center),
                    Quaternion.Inverse(table.rotation)*link.a.root.rotation, link.part==selected);
            }
        }

        public float Separation(Part link)
        {
            if (link==null || !objects.TryGetValue(link.id,out var obj) || obj.a==null || obj.b==null) return 0;
            return Vector3.Distance(obj.a.Center,obj.b.Center);
        }

        void Arrow()
        {
            if(!marker || selected==null || !selected.Moving) return;
            LabArt.Velocity(marker,selected,table.TransformDirection(Read(selected).velocity));
        }

        public void Select(Part part)
        {
            bool updateLinks=selected!=null && selected.Link;
            if(marker) { marker.gameObject.SetActive(false); Object.Destroy(marker.gameObject); }
            marker=null;
            selected=part;
            if(updateLinks || (part!=null && part.Link)) DrawLinks();
            if(part==null || part.Link) return;
            marker=Child(objects[part.id].root,"Selection");
            LabArt.Highlight(marker,part);
            Arrow();
        }

        internal Vector3 VisibleCenter(Part p) =>
            !p.Link && objects.TryGetValue(p.id,out var obj) ? table.InverseTransformPoint(obj.Center) : p.Center;

        public Part Hit(Ray ray)
        {
            float nearest=float.PositiveInfinity;
            Part result=null;
            if(Physics.Raycast(ray,out var hit,nearest,Physics.DefaultRaycastLayers,QueryTriggerInteraction.Collide)
                && hitMap.TryGetValue(hit.collider,out var item))
            {
                nearest=hit.distance; result=item.part;
            }
            // Pick a link by closest approach of ray and segment. No moving
            // link colliders are necessary and the spring never blocks a body.
            foreach(var link in links)
            {
                if(link.a==null || link.b==null) continue;
                Vector3 a=link.a.Center, b=link.b.Center;
                if(link.part.kind==Kind.Hinge)
                {
                    var axle=link.a.root.forward*.095f;
                    b=a+axle; a-=axle;
                }
                Vector3 sag=Vector3.zero;
                if(link.part.kind==Kind.Rope)
                    sag=table.TransformDirection(LabArt.RopeSag(table.InverseTransformPoint(a),
                        table.InverseTransformPoint(b),link.part.length));
                int segments=sag.sqrMagnitude>1e-6f ? 8 : 1;
                Vector3 start=a;
                for(int i=1;i<=segments;i++)
                {
                    float t=(float)i/segments;
                    Vector3 end=Vector3.Lerp(a,b,t)+4*t*(1-t)*sag;
                    Vector3 v=end-start;
                    Vector3 normal=Vector3.ProjectOnPlane(v,ray.direction);
                    float u=normal.sqrMagnitude<1e-9f ? .5f :
                        Mathf.Clamp01(Vector3.Dot(ray.origin-start,normal)/normal.sqrMagnitude);
                    Vector3 point=start+u*v;
                    float along=Vector3.Dot(point-ray.origin,ray.direction);
                    if(along>0 && along<nearest && (ray.GetPoint(along)-point).sqrMagnitude<.014f*.014f)
                    {
                        nearest=along; result=link.part;
                    }
                    start=end;
                }
            }
            return result;
        }

        // Supply surface velocity at the contact itself. PhysX still resolves
        // Coulomb friction and the torque on any rolling body. The callback can
        // run on worker threads, so use only cached values during Simulate.
        void StartBelts()
        {
            if(belts.Count==0) return;
            foreach(var belt in belts)
            {
                var c=belt.colliders[0];
                c.hasModifiableContacts=true;
                beltContacts[c.GetInstanceID()]=new BeltContact {
                    velocity=belt.root.right*belt.part.speed, up=belt.root.up, center=belt.Center
                };
            }
            Physics.ContactModifyEvent+=DriveBelts;
            Physics.ContactModifyEventCCD+=DriveBelts;
            subscribed=true;
        }

        void StopBelts()
        {
            if(!subscribed) return;
            Physics.ContactModifyEvent-=DriveBelts;
            Physics.ContactModifyEventCCD-=DriveBelts;
            subscribed=false;
            beltContacts.Clear();
        }

        void DriveBelts(PhysicsScene scene, NativeArray<ModifiableContactPair> pairs)
        {
            for(int i=0;i<pairs.Length;i++)
            {
                var pair=pairs[i];
                bool first=beltContacts.TryGetValue(pair.colliderInstanceID,out var belt);
                if(!first && !beltContacts.TryGetValue(pair.otherColliderInstanceID,out belt)) continue;
                // Target velocity is the first contact body's velocity relative
                // to the second. Only the upper face of the belt is driven.
                for(int j=0;j<pair.contactCount;j++)
                    if(Vector3.Dot(pair.GetPoint(j)-belt.center,belt.up)>0 &&
                        Mathf.Abs(Vector3.Dot(pair.GetNormal(j),belt.up))>.7f)
                        pair.SetTargetVelocity(j,first ? -belt.velocity : belt.velocity);
            }
        }

        static RigidbodyConstraints Locks(int bits)
        {
            var c=RigidbodyConstraints.None;
            if((bits&1)!=0) c|=RigidbodyConstraints.FreezePositionX;
            if((bits&2)!=0) c|=RigidbodyConstraints.FreezePositionY;
            if((bits&4)!=0) c|=RigidbodyConstraints.FreezePositionZ;
            if((bits&8)!=0) c|=RigidbodyConstraints.FreezeRotationX;
            if((bits&16)!=0) c|=RigidbodyConstraints.FreezeRotationY;
            if((bits&32)!=0) c|=RigidbodyConstraints.FreezeRotationZ;
            return c;
        }

        static Vector3 DesignBalance(Piece obj)
        {
            var p=obj.part;
            float y=p.kind==Kind.Cart ? p.ChassisBalance : p.kind==Kind.Cone ? p.Height*.28f : p.Height*.5f;
            var center=obj.root.TransformPoint(Vector3.up*y);
            if(obj.load==null) return center;
            return (center*p.mass + obj.load.Center*p.payload)/(p.mass+p.payload);
        }

        static void SetLoadedInertia(Piece obj)
        {
            // Uniform chassis and cylindrical load. Applying the parallel-axis
            // theorem here keeps mass sliders independent of collider volumes.
            var host=obj.part;
            var load=obj.load.part;
            float l=host.Length*host.scale, h=host.Height*host.scale, w=host.Width*host.scale;
            float r=.5f*load.Length*load.scale, t=load.Height*load.scale;
            float hostY=host.kind==Kind.Cart ? host.ChassisBalance*host.scale : .5f*h;
            float dy=hostY-obj.body.centerOfMass.y;
            float loadDy=h+.5f*t-obj.body.centerOfMass.y;
            float transverse=host.mass*dy*dy+load.mass*(loadDy*loadDy+(3*r*r+t*t)/12f);
            obj.body.inertiaTensorRotation=Quaternion.identity;
            obj.body.inertiaTensor=new Vector3(
                host.mass*(h*h+w*w)/12f+transverse,
                host.mass*(l*l+w*w)/12f+load.mass*r*r*.5f,
                host.mass*(l*l+h*h)/12f+transverse);
        }

        public void Begin(Experiment e)
        {
            RefreshRails();
            Physics.gravity=table.TransformDirection(new Vector3(e.gravityX,-e.gravity,e.gravityZ));
            floorMaterial.dynamicFriction=floorMaterial.staticFriction=e.friction;
            foreach(var obj in objects.Values)
            {
                var p=obj.part;
                if(p.Link) continue;
                obj.material.bounciness=p.bounce>=0 ? p.bounce : (p.Moving ? e.bounce : 0);
                if(p.mount!=0) obj.root.SetParent(objects[p.mount].root,true);
            }
            Physics.SyncTransforms();
            foreach(var obj in objects.Values)
            {
                var p=obj.part;
                if(!p.Moving || p.mount!=0) continue;
                tracked.Add(obj);
                if(!p.locked)
                {
                    var rb=obj.body=obj.root.gameObject.AddComponent<Rigidbody>();
                    rb.mass=p.mass+p.payload;
                    if(obj.load!=null || p.kind==Kind.Cart)
                    {
                        // Unity's centerOfMass is local to the rigidbody without
                        // transform scale. Compute the weighted offset in metres.
                        rb.centerOfMass=Quaternion.Inverse(rb.rotation)*(DesignBalance(obj)-rb.position);
                    }
                    if(obj.load!=null) SetLoadedInertia(obj);
                    rb.constraints=Locks(p.locks);
                    rb.useGravity=p.gravityScale==1;
                    rb.drag=p.drag;
                    rb.angularDrag=.012f+p.drag;
                    rb.maxAngularVelocity=240;
                    rb.solverIterations=14;
                    rb.solverVelocityIterations=6;
                    bool convex=obj.mesh || obj.load!=null;
                    rb.collisionDetectionMode=convex ? CollisionDetectionMode.ContinuousSpeculative
                        : CollisionDetectionMode.ContinuousDynamic;
                    rb.velocity=table.TransformDirection(MotionLaws.InitialVelocity(p));
                    rb.angularVelocity=table.TransformDirection(MotionLaws.InitialSpin(p));
                    obj.previous=rb.worldCenterOfMass;
                    obj.previousCenter=obj.Center;
                    obj.previousRotation=rb.rotation;
                    obj.previousVelocity=rb.velocity;
                    obj.peak=rb.velocity.magnitude;
                    live.Add(obj);
                }
                obj.samples.Add(Read(p));
            }
            foreach(var link in links)
            {
                if(link.a==null || link.b==null) continue;
                link.rest=link.part.length>0 ? link.part.length : Separation(link.part);
                if(link.part.kind==Kind.Hinge) Hinge(link);
            }
            StartBelts();
        }

        static void Hinge(Piece link)
        {
            var a=link.a;
            var b=link.b;
            var owner=a.body ? a : b;
            var other=owner==a ? b : a;
            if(!owner.body) return;
            // A fixes the pivot *and* axis even when A is a static fixture and
            // the HingeJoint must be attached to the second body.
            var j=owner.root.gameObject.AddComponent<HingeJoint>();
            j.autoConfigureConnectedAnchor=false;
            j.connectedBody=other.body;
            j.anchor=owner.root.InverseTransformPoint(a.Center);
            j.connectedAnchor=other.body ? other.root.InverseTransformPoint(a.Center) : a.Center;
            j.axis=owner.root.InverseTransformDirection(a.root.forward);
            j.enableCollision=false;
            // A fixed support has no rigidbody. Explicitly exclude its colliders.
            var one=a.root.GetComponentsInChildren<Collider>();
            var two=b.root.GetComponentsInChildren<Collider>();
            foreach(var c in one) foreach(var d in two) Physics.IgnoreCollision(c,d);
        }

        static Vector3 PointVelocity(Piece obj) =>
            obj.body ? obj.body.GetPointVelocity(obj.Center) : Vector3.zero;

        static Vector3 Response(Piece obj, Vector3 axis) =>
            obj.body ? MotionLaws.Unlocked(axis,obj.part.locks)/obj.body.mass : Vector3.zero;

        static void Spring(Piece link)
        {
            var a=link.a;
            var b=link.b;
            Vector3 delta=b.Center-a.Center;
            float length=delta.magnitude;
            Vector3 n=length>.00001f ? delta/length : a.root.right;
            float inverseMass=Vector3.Dot(n,Response(a,n)+Response(b,n));
            float relative=Vector3.Dot(n,PointVelocity(b)-PointVelocity(a));
            float force=MotionLaws.Tension(length-link.rest,relative,
                link.part.stiffness,link.part.damping,inverseMass,Step);
            if(a.body) a.body.AddForceAtPosition(force*n,a.Center);
            if(b.body) b.body.AddForceAtPosition(-force*n,b.Center);
        }

        // Position and velocity projections for a massless distance constraint.
        // Inverse mass shares the correction. The rope permits inward motion.
        // Axis locks contribute zero effective mass along the blocked axes.
        static void DistanceConstraint(Piece link)
        {
            var a=link.a;
            var b=link.b;
            Vector3 delta=b.Center-a.Center;
            float length=delta.magnitude;
            float error=length-link.rest;
            bool rope=link.part.kind==Kind.Rope;
            if(rope && error<-.00001f) return;
            Vector3 n=length>.00001f ? delta/length : a.root.right;
            Vector3 aa=Response(a,n), bb=Response(b,n);
            float total=Vector3.Dot(n,aa+bb);
            if(total<.00001f) return;
            float relative=Vector3.Dot(n,PointVelocity(b)-PointVelocity(a));
            if(rope) { error=Mathf.Max(0,error); relative=Mathf.Max(0,relative); }
            // Cap projection of conflicting constraints or an edited rest length.
            float shift=Mathf.Clamp(error,-.006f,.006f)/total;
            float impulse=relative/total;
            if(a.body)
            {
                a.body.position+=Vector3.ClampMagnitude(aa*shift,.006f);
                a.body.velocity+=aa*impulse;
            }
            if(b.body)
            {
                b.body.position-=Vector3.ClampMagnitude(bb*shift,.006f);
                b.body.velocity-=bb*impulse;
            }
        }

        static bool BreaksBeam(Piece obj, Piece gate, Part.GateFrame frame, float fraction)
        {
            // Evaluate the finite beams at the instant the centre crossed the
            // gate. Carry those rays into the current body pose so PhysX can
            // test the actual convex solids, including gaps under a cart.
            Vector3 center = obj.Center;
            Vector3 at = Vector3.Lerp(obj.previousCenter,center,fraction);
            Quaternion rotation = obj.body.rotation;
            Quaternion delta = rotation * Quaternion.Inverse(
                Quaternion.Slerp(obj.previousRotation,rotation,fraction));
            float span = frame.Clearance * gate.part.scale;
            var direction = delta * gate.root.forward;
            bool Cuts(Piece piece, Ray ray)
            {
                foreach (var c in piece.colliders)
                    if (c.Raycast(ray,out _,span) || c.ClosestPoint(ray.origin) == ray.origin) return true;
                return false;
            }
            for (int i=0; i<Part.GateFrame.Beams; ++i)
            {
                var source = gate.root.TransformPoint(new Vector3(0,frame.Beam(i),-.5f * frame.Clearance));
                var ray = new Ray(center + delta * (source-at),direction);
                if (Cuts(obj,ray) || (obj.load != null && Cuts(obj.load,ray))) return true;
            }
            return false;
        }

        void Sense(Piece obj)
        {
            var center=obj.Center;
            var velocity=obj.body.velocity;
            foreach(var gate in gates)
            {
                var p=gate.part;
                var start=gate.root.InverseTransformPoint(obj.previousCenter);
                var end=gate.root.InverseTransformPoint(center);
                var frame = new Part.GateFrame(p);
                if(!MotionLaws.Crosses(start,end,frame.Clearance,frame.Opening,out float fraction) ||
                    !BreaksBeam(obj,gate,frame,fraction)) continue;
                p.gateCount++;
                float when=time-Step+fraction*Step;
                if(when<p.gateTime) continue;
                p.gateTime=when;
                p.gateSpeed=Vector3.Lerp(obj.previousVelocity,velocity,fraction).magnitude;
            }
            obj.previousCenter=center;
            obj.previousRotation=obj.body.rotation;
            obj.previousVelocity=velocity;
        }

        // Use the exact same applied vector for the solver, arrows and graph.
        // X/Z rotate with the body. The Y control is vertical in the lab.
        Vector3 Applied(Piece obj)
        {
            var p=obj.part;
            var orientation=obj.body ? obj.body.rotation : table.rotation*p.Rotation;
            return orientation*new Vector3(p.force,0,p.sideForce)+table.up*p.upForce;
        }

        internal bool ForceAt(Part p,out Vector3 center,out Vector3 force)
        {
            center=force=Vector3.zero;
            if(!p.Moving || p.locked || p.mount!=0 || (p.force==0 && p.sideForce==0 && p.upForce==0))
                return false;
            var obj=Lookup(p);
            if(obj==null) return false;
            force=Applied(obj);
            center=obj.body ? obj.body.worldCenterOfMass : DesignBalance(obj);
            return force.sqrMagnitude>1e-10f;
        }

        public void Advance()
        {
            if(OutOfBounds) return;
            foreach(var obj in live)
            {
                var p=obj.part;
                var rb=obj.body;
                if(!rb.useGravity && p.gravityScale!=0)
                    rb.AddForce(Physics.gravity*p.gravityScale,ForceMode.Acceleration);
                if(p.force!=0 || p.sideForce!=0 || p.upForce!=0)
                    rb.AddForce(Applied(obj),ForceMode.Force);
            }
            foreach(var link in links)
                if(link.part.kind==Kind.Spring && link.a!=null && link.b!=null) Spring(link);
            Physics.Simulate(Step);
            // Several passes let connected chains share the impulse.
            for(int k=0;k<4 && links.Count>0;k++)
                foreach(var link in links)
                    if((link.part.kind==Kind.Rope || link.part.kind==Kind.Rod) && link.a!=null && link.b!=null)
                        DistanceConstraint(link);
            time=++steps*Step;
            foreach(var obj in live)
            {
                var rb=obj.body;
                var center=rb.worldCenterOfMass;
                Vector3 ds=center-obj.previous;
                obj.distance+=ds.magnitude;
                obj.previous=center;
                obj.peak=Mathf.Max(obj.peak,rb.velocity.magnitude);
                if(obj.part.kind==Kind.Cart)
                    obj.roll+=Vector3.Dot(ds,obj.root.right)/(obj.part.WheelRadius*obj.part.scale)*Mathf.Rad2Deg;
                if(gates.Count!=0) Sense(obj);
                var local=table.InverseTransformPoint(center);
                // Pause on a fall or a runaway numerical state, never for an
                // ordinary throw or a body placed beyond the old board.
                float extent = rails ? 4 : FloorRadius;
                if (!(local.y >= -2 && local.y <= FloorRadius &&
                      Mathf.Abs(local.x) <= extent && Mathf.Abs(local.z) <= extent)) OutOfBounds=true;
            }
            if(steps%3==0 || OutOfBounds)
                foreach(var obj in tracked) obj.samples.Add(Read(obj.part));
        }

        public void Animate()
        {
            foreach (var obj in live)
                if (obj.part.kind==Kind.Cart) LabArt.Wheels(obj.art,obj.roll);
            foreach(var belt in belts)
                LabArt.Belt(belt.art,belt.part.speed*time/belt.part.scale);
            DrawLinks();
            Arrow();
        }

        Piece Lookup(Part p)
        {
            if(p==null) return null;
            objects.TryGetValue(p.mount==0 ? p.id : p.mount,out var obj);
            return obj;
        }

        public Sample Read(Part p)
        {
            var obj=Lookup(p);
            if(obj==null || !obj.part.Moving) return default;
            var rb=obj.body;
            var velocity=rb ? table.InverseTransformDirection(rb.velocity) : MotionLaws.InitialVelocity(obj.part);
            var angular=rb ? table.InverseTransformDirection(rb.angularVelocity) : MotionLaws.InitialSpin(obj.part);
            var position=table.InverseTransformPoint(rb ? rb.worldCenterOfMass : DesignBalance(obj));
            float mass=obj.part.mass+obj.part.payload;
            var gravity=new Vector3(design.gravityX,-design.gravity,design.gravityZ)*obj.part.gravityScale;
            var sample=new Sample { time=time, step=steps, position=position, velocity=velocity, angularVelocity=angular,
                speed=velocity.magnitude, distance=obj.distance, mass=mass, energy=.5f*mass*velocity.sqrMagnitude,
                potential=-mass*Vector3.Dot(gravity,position), weight=mass*gravity.magnitude,
                appliedForce=obj.part.locked ? Vector3.zero : table.InverseTransformDirection(Applied(obj)) };
            sample.Measure(obj.samples);
            return sample;
        }
        public List<Sample> Readings(Part p) => Lookup(p)?.samples;
        public float Peak(Part p) => Lookup(p)?.peak ?? 0;

        public void Dispose()
        {
            StopBelts();
            foreach(var obj in objects.Values) Remove(obj);
            Object.Destroy(floorMaterial);
            Object.Destroy(railMaterial);
            if(table) Object.Destroy(table.gameObject);
        }
    }
}
