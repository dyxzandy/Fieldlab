using UnityEngine;

namespace Fieldlab
{
    // Small, engine-independent calculations in SI units. Forces and constraint
    // impulses act along the line from the first endpoint to the second.
    internal static class MotionLaws
    {
        public static Vector3 Unlocked(Vector3 v, int mask) => new Vector3(
            (mask & 1)==0 ? v.x : 0, (mask & 2)==0 ? v.y : 0, (mask & 4)==0 ? v.z : 0);

        public static Vector3 InitialVelocity(Part p)
        {
            if(p.locked) return Vector3.zero;
            return Unlocked(p.Rotation*new Vector3(p.speed,0,p.sideSpeed)+Vector3.up*p.upSpeed,p.locks);
        }

        public static Vector3 InitialSpin(Part p)
        {
            if(p.locked) return Vector3.zero;
            var spin=Unlocked(new Vector3(p.spinX,p.spinY,p.spinZ),p.locks>>3);
            return p.Rotation*spin*Mathf.Deg2Rad;
        }

        // Hooke's law and viscous damping at the end of a short implicit step.
        // The denominator limits instability for large k or very light masses.
        public static float Tension(float stretch, float separatingSpeed, float k, float c,
            float inverseMass, float dt)
        {
            float effectiveDamping = c + k*dt;
            return (k*stretch + effectiveDamping*separatingSpeed) / (1f+dt*effectiveDamping*inverseMass);
        }

        // Evaluate a swept segment in gate-local space. Interpolation gives a
        // sub-step time. An exact hit on the plane belongs to the incoming step.
        public static bool Crosses(Vector3 start, Vector3 end, float width, float height, out float fraction)
        {
            fraction=0;
            if(!((start.x<0 && end.x>=0) || (start.x>0 && end.x<=0))) return false;
            fraction=start.x/(start.x-end.x);
            var at=start+(end-start)*fraction;
            return Mathf.Abs(at.z)<=width*.5f && at.y>=0 && at.y<=height;
        }
    }
}
