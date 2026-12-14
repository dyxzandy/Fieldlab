using System.Linq;
using UnityEditor;
using UnityEditor.XR.ARCore;
using UnityEditor.XR.ARKit;
using UnityEditor.XR.Management;
using UnityEditor.XR.Management.Metadata;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.XR.ARCore;
using UnityEngine.XR.ARKit;
using UnityEngine.XR.Management;

namespace Fieldlab.Editor
{
    /// <summary>Creates native Unity project assets for the currently selected phone platform.</summary>
    public static class MobileSetup
    {
        const string Scene = "Assets/Scenes/Classroom.unity";
        const string SettingsRoot = "Assets/XR";

        [MenuItem("Fieldlab/Configure mobile AR")]
        public static void Configure()
        {
            var target = EditorUserBuildSettings.activeBuildTarget;
            if (target != BuildTarget.Android && target != BuildTarget.iOS)
            {
                Debug.LogWarning("First switch the active build platform to Android or iOS in File > Build Settings.");
                return;
            }

            if (EditorApplication.isPlayingOrWillChangePlaymode)
            {
                Debug.LogWarning("Exit Play mode before configuring AR.");
                return;
            }

            if (!AssetDatabase.IsValidFolder(SettingsRoot)) AssetDatabase.CreateFolder("Assets", "XR");
            var group = BuildPipeline.GetBuildTargetGroup(target);
            var loader = target == BuildTarget.Android ? typeof(ARCoreLoader) : typeof(ARKitLoader);
            if (!EnableLoader(group, loader.FullName))
            {
                Debug.LogError($"Could not activate {loader.Name}. Check the {group} provider in XR Plug-in Management.");
                return;
            }

            if (target == BuildTarget.Android) ConfigureAndroid();
            else ConfigureIOS();

            string id = PlayerSettings.GetApplicationIdentifier(group);
            if (string.IsNullOrEmpty(id) || id.StartsWith("com.DefaultCompany."))
                PlayerSettings.SetApplicationIdentifier(group, "org.fieldlab.classroom");

            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToLandscapeLeft = PlayerSettings.allowedAutorotateToLandscapeRight = true;
            PlayerSettings.allowedAutorotateToPortrait = PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;

            var others = EditorBuildSettings.scenes.Where(scene => scene.path != Scene);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Scene, true) }.Concat(others).ToArray();
            AssetDatabase.SaveAssets();

#if !ENABLE_LEGACY_INPUT_MANAGER
            Debug.LogWarning("Set Player > Other Settings > Active Input Handling to Both, then restart Unity.");
#endif
            Debug.Log($"Fieldlab configured for {group} with {loader.Name}. Wait for script compilation before building.");
        }

        static bool EnableLoader(BuildTargetGroup group, string loader)
        {
            var key = XRGeneralSettings.k_SettingsKey;
            if (!EditorBuildSettings.TryGetConfigObject(key, out XRGeneralSettingsPerBuildTarget settings) || !settings)
            {
                settings = LoadOrCreate<XRGeneralSettingsPerBuildTarget>();
                EditorBuildSettings.AddConfigObject(key, settings, true);
            }

            if (!settings.HasManagerSettingsForBuildTarget(group))
                settings.CreateDefaultManagerSettingsForBuildTarget(group);
            var general = settings.SettingsForBuildTarget(group);
            general.InitManagerOnStart = true;
            EditorUtility.SetDirty(settings);
            EditorUtility.SetDirty(general);
            if (!XRPackageMetadataStore.IsLoaderAssigned(loader, group))
                XRPackageMetadataStore.AssignLoader(general.Manager, loader, group);
            EditorUtility.SetDirty(general.Manager);
            AssetDatabase.SaveAssets();
            return XRPackageMetadataStore.IsLoaderAssigned(loader, group);
        }

        static T LoadOrCreate<T>() where T : ScriptableObject
        {
            string path = SettingsRoot + "/" + typeof(T).Name + ".asset";
            var settings = AssetDatabase.LoadAssetAtPath<T>(path);
            if (settings) return settings;
            settings = ScriptableObject.CreateInstance<T>();
            AssetDatabase.CreateAsset(settings, path);
            return settings;
        }

        static void ConfigureAndroid()
        {
            var settings = ARCoreSettings.currentSettings;
            if (!settings) ARCoreSettings.currentSettings = settings = LoadOrCreate<ARCoreSettings>();
            settings.requirement = ARCoreSettings.Requirement.Optional;
            settings.depth = ARCoreSettings.Requirement.Optional;
            EditorUtility.SetDirty(settings);

            PlayerSettings.SetScriptingBackend(BuildTargetGroup.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            if ((int)PlayerSettings.Android.minSdkVersion < 24)
                PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.OpenGLES3 });
        }

        static void ConfigureIOS()
        {
            var settings = ARKitSettings.currentSettings;
            if (!settings) ARKitSettings.currentSettings = settings = LoadOrCreate<ARKitSettings>();
            settings.requirement = ARKitSettings.Requirement.Optional;
            settings.faceTracking = false;
            EditorUtility.SetDirty(settings);

            PlayerSettings.iOS.cameraUsageDescription =
                "Fieldlab uses the camera to locate a flat surface and show the physics lab in your room.";
            PlayerSettings.iOS.targetOSVersionString = "13.0";
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.iOS, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.iOS, new[] { GraphicsDeviceType.Metal });
        }
    }
}
