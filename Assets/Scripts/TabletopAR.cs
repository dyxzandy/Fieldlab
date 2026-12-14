using System.Collections;
using System.Collections.Generic;
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.XR;
#else
using UnityEngine.SpatialTracking;
#endif

namespace Fieldlab
{
    // Keep all rigidbodies in the lab's coordinate system. The AR camera and its
    // trackables move together as the device refines the pose of the anchor.
    [DefaultExecutionOrder(-50)]
    public sealed class TabletopAR : MonoBehaviour
    {
        public Vector3 WorkspaceCenter { get; set; }
        public bool IsAR { get; private set; }
        public bool IsPlacing { get; private set; }
        public bool HasPose { get; private set; }
        public bool TrackingLost { get; private set; }
        public string Status { get; private set; } = "";
        public Camera View => IsAR && rig && rig.activeSelf ? mobile : desktop;

        Camera desktop, mobile;
        Transform table;
        GameObject rig;
        XROrigin origin;
        ARRaycastManager rays;
        ARCameraManager cameraManager;
        ARAnchor anchor;
        LineRenderer outline;
        Material outlineMaterial;
        readonly List<ARRaycastHit> hits = new List<ARRaycastHit>();
        Pose candidate;
        int request;
        float started;

        public void Initialize(Camera desktop, Transform table)
        {
            this.desktop = desktop;
            this.table = table;
#if (UNITY_ANDROID || UNITY_IOS) && !UNITY_EDITOR
            StartPlacement();
#else
            DesktopMode();
#endif
        }

        public void StartPlacement()
        {
            if (!Application.isMobilePlatform || Application.isEditor)
            {
                Status = "AR needs a supported phone or tablet.";
                return;
            }

            ReleaseAnchor();
            IsAR = IsPlacing = true;
            HasPose = TrackingLost = false;
            table.gameObject.SetActive(false);
            Status = "Checking AR support...";
            StartCoroutine(EnterAR(++request));
        }

        IEnumerator EnterAR(int ticket)
        {
            // Finish in-flight native requests even when the user switches back
            // to the virtual view. Only the latest request can enable the rig.
            yield return ARSession.CheckAvailability();
            if (ticket != request) yield break;
            if (ARSession.state == ARSessionState.NeedsInstall || ARSession.state == ARSessionState.Installing)
            {
                Status = "Waiting for AR services...";
                yield return ARSession.Install();
                if (ticket != request) yield break;
            }

            if (ARSession.state == ARSessionState.Unsupported || ARSession.state == ARSessionState.NeedsInstall)
            {
                DesktopMode();
                Status = "AR unavailable. Using the virtual table.";
                yield break;
            }

            if (!rig) MakeRig();
            started = Time.unscaledTime;
            desktop.enabled = false;
            rig.SetActive(true);
            Status = "Move slowly over a level surface.";
        }

        void MakeRig()
        {
            // Build while inactive so XROrigin.Awake sees the correct camera.
            rig = new GameObject("Mobile AR");
            rig.SetActive(false);
            var session = Child("AR Session", rig.transform);
            session.AddComponent<ARSession>();
            session.AddComponent<ARInputManager>();

            var space = Child("XR Origin", rig.transform);
            origin = space.AddComponent<XROrigin>();
            var offset = Child("Camera Offset", space.transform);
            var lens = Child("AR Camera", offset.transform);
            lens.tag = "MainCamera";
            mobile = lens.AddComponent<Camera>();
            mobile.clearFlags = CameraClearFlags.SolidColor;
            mobile.backgroundColor = new Color32(17, 27, 40, 255);
            mobile.nearClipPlane = 0.025f;
            mobile.farClipPlane = 30f;
            mobile.allowHDR = false;
            cameraManager = lens.AddComponent<ARCameraManager>();
            lens.AddComponent<ARCameraBackground>();

            var driver = lens.AddComponent<TrackedPoseDriver>();
#if ENABLE_INPUT_SYSTEM
            // Same bindings as AR Foundation 5.1's mobile XR Origin template.
            var position = new InputAction("Position", binding: "<XRHMD>/centerEyePosition",
                expectedControlType: "Vector3");
            position.AddBinding("<HandheldARInputDevice>/devicePosition");
            var rotation = new InputAction("Rotation", binding: "<XRHMD>/centerEyeRotation",
                expectedControlType: "Quaternion");
            rotation.AddBinding("<HandheldARInputDevice>/deviceRotation");
            driver.positionInput = new InputActionProperty(position);
            driver.rotationInput = new InputActionProperty(rotation);
#else
            driver.SetPoseSource(TrackedPoseDriver.DeviceType.GenericXRDevice, TrackedPoseDriver.TrackedPose.ColorCamera);
            driver.UseRelativeTransform = false;
#endif
            origin.Origin = space;
            origin.Camera = mobile;
            origin.CameraFloorOffsetObject = offset;
            origin.CameraYOffset = 0f;
            space.AddComponent<ARPlaneManager>().requestedDetectionMode = PlaneDetectionMode.Horizontal;
            space.AddComponent<ARAnchorManager>();
            rays = space.AddComponent<ARRaycastManager>();

            // A full-size outline makes the size and yaw evident before placement.
            outline = Child("Table footprint", rig.transform).AddComponent<LineRenderer>();
            outlineMaterial = new Material(Resources.Load<Shader>("FieldlabSurface"));
            outline.sharedMaterial = outlineMaterial;
            outline.useWorldSpace = false;
            outline.loop = true;
            outline.startColor = outline.endColor = new Color32(55, 220, 182, 195);
            outline.startWidth = outline.endWidth = 0.006f;
            outline.positionCount = 4;
            outline.SetPositions(new[] {
                new Vector3(-.8f, 0, -.43f), new Vector3(-.8f, 0, .43f),
                new Vector3(.8f, 0, .43f), new Vector3(.8f, 0, -.43f)
            });
            outline.enabled = false;
        }

        static GameObject Child(string label, Transform parent)
        {
            var child = new GameObject(label);
            child.transform.SetParent(parent, false);
            return child;
        }

        void Update()
        {
            if (!IsAR || !rig || !rig.activeSelf) return;
            if (ARSession.state != ARSessionState.SessionTracking)
            {
                HasPose = false;
                TrackingLost = !IsPlacing;
                outline.enabled = false;
                Status = TrackingHint();
                return;
            }

            if (!IsPlacing)
            {
                TrackingLost = !anchor || (!anchor.pending && anchor.trackingState != TrackingState.Tracking);
                if (!TrackingLost) AlignCameraSpace();
                Status = TrackingLost ? "Look back at the surface or place again." : "";
                return;
            }

            HasPose = FindSurface();
            outline.enabled = HasPose;
            if (HasPose) outline.transform.SetPositionAndRotation(candidate.position, candidate.rotation);
            Status = HasPose ? "Check the outline, then place the lab." : "Scan a level table or floor slowly.";
        }

        string TrackingHint()
        {
            if (Time.unscaledTime - started > 3f && !cameraManager.permissionGranted)
                return "Allow camera access or use the virtual table.";
            switch (ARSession.notTrackingReason)
            {
                case NotTrackingReason.InsufficientLight: return "Try a brighter surface.";
                case NotTrackingReason.InsufficientFeatures: return "Aim at a surface with a visible pattern.";
                case NotTrackingReason.ExcessiveMotion: return "Move the device more slowly.";
                case NotTrackingReason.CameraUnavailable: return "Camera unavailable. Check permissions.";
                default: return "Move slowly over a level surface.";
            }
        }

        bool FindSurface()
        {
            var center = new Vector2(Screen.width * .5f, Screen.height * .5f);
            if (!rays.Raycast(center, hits, TrackableType.PlaneWithinPolygon)) return false;
            foreach (var hit in hits)
            {
                var plane = hit.trackable as ARPlane;
                if (!plane || plane.alignment != PlaneAlignment.HorizontalUp ||
                    plane.trackingState != TrackingState.Tracking) continue;
                // A horizontal screen-right vector keeps yaw stable even when
                // the lens points straight down at the table.
                var forward = Vector3.Cross(mobile.transform.right, Vector3.up);
                if (forward.sqrMagnitude < .01f)
                    forward = Vector3.ProjectOnPlane(mobile.transform.forward, Vector3.up);
                candidate = new Pose(hit.pose.position, Quaternion.LookRotation(forward, Vector3.up));
                return true;
            }
            return false;
        }

        public void Place()
        {
            if (!IsPlacing || !HasPose || ARSession.state != ARSessionState.SessionTracking) return;

            var marker = Child("Table anchor", origin.TrackablesParent);
            marker.transform.SetPositionAndRotation(candidate.position, candidate.rotation);
            anchor = marker.AddComponent<ARAnchor>();
            AlignCameraSpace();
            IsPlacing = HasPose = false;
            outline.enabled = false;
            table.gameObject.SetActive(true);
            Status = "";
        }

        void AlignCameraSpace()
        {
            // Session space is the XR Origin's local space. Apply the inverse
            // anchor pose so tracking refinements cannot push the apparatus.
            var t = anchor.transform;
            Quaternion rotation = table.rotation * Quaternion.Inverse(t.localRotation);
            // The anchor is at the underside of the bench's rubber feet.
            Vector3 footPlane = table.TransformPoint(WorkspaceCenter.x, -.0655f, WorkspaceCenter.z);
            origin.transform.SetPositionAndRotation(footPlane - rotation * t.localPosition, rotation);
        }

        void ReleaseAnchor()
        {
            if (!anchor) return;
            anchor.gameObject.SetActive(false);
            Destroy(anchor.gameObject);
            anchor = null;
        }

        public void DesktopMode()
        {
            ++request;
            ReleaseAnchor();
            IsAR = IsPlacing = HasPose = TrackingLost = false;
            if (outline) outline.enabled = false;
            if (rig) rig.SetActive(false);
            desktop.enabled = true;
            table.gameObject.SetActive(true);
            Status = "";
        }

        void OnDestroy()
        {
            if (rig) Destroy(rig);
            if (outlineMaterial) Destroy(outlineMaterial);
        }
    }
}
