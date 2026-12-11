import yogaChildsPoseImg from "../assets/images/yoga_childs_pose_1795338834314.jpg";
import yogaNeckReleaseImg from "../assets/images/yoga_neck_release_1795338841723.jpg";
import yogaCatCowImg from "../assets/images/yoga_cat_cow_1795338837886.jpg";
import yogaLegsUpWallImg from "../assets/images/yoga_legs_up_wall_1795338836026.jpg";
import yogaSeatedFoldImg from "../assets/images/yoga_seated_forward_fold_1796652431315.jpg";
import yogaSupineTwistImg from "../assets/images/yoga_supine_twist_1796652430999.jpg";
import yogaButterflyImg from "../assets/images/yoga_butterfly_stretch_1796652432166.jpg";
import yogaShoulderOpenerImg from "../assets/images/yoga_shoulder_opener_1796652457290.jpg";
import yogaDownwardDogImg from "../assets/images/yoga_downward_dog_1796652496681.jpg";
import yogaCobraPoseImg from "../assets/images/yoga_cobra_pose_1796652505987.jpg";
import yogaTreePoseImg from "../assets/images/yoga_tree_pose_1796652498342.jpg";
import yogaBridgePoseImg from "../assets/images/yoga_bridge_pose_1796652502919.jpg";
import yogaHappyBabyStudioImg from "../assets/images/yoga_happy_baby_studio_1796655050903.jpg";
import yogaSavasanaStudioImg from "../assets/images/yoga_savasana_studio_1796655054706.jpg";
import yogaSphinxStudioImg from "../assets/images/yoga_sphinx_studio_1796655053903.jpg";
import yogaLowLungeStudioImg from "../assets/images/yoga_low_lunge_studio_1796655055774.jpg";
import yogaRagdollStudioImg from "../assets/images/yoga_ragdoll_studio_1796655057659.jpg";
import yogaEagleArmsStudioImg from "../assets/images/yoga_eagle_arms_studio_1796655057037.jpg";
import yogaReclinedButterflyImg from "../assets/images/yoga_reclined_butterfly_1796653728951.jpg";
import yogaWarriorTwoImg from "../assets/images/yoga_warrior_two_1796653722632.jpg";
import yogaThreadNeedleImg from "../assets/images/yoga_thread_needle_1796653720704.jpg";
import yogaPigeonPoseImg from "../assets/images/yoga_pigeon_pose_1796653732757.jpg";
import yogaSideBendImg from "../assets/images/yoga_side_bend_1796653724892.jpg";
import type { YogaArtworkKey } from "../components/YogaPoseArtwork";

export type YogaCategory = "restorative" | "mobility" | "energy" | "breathwork";
export type YogaRoutineId = "all" | "desk" | "sleep" | "morning" | "anxiety" | "hips";

export interface YogaPose {
  id: string;
  name: string;
  sanskrit: string;
  category: YogaCategory;
  focusArea: string;
  level: "Gentle" | "Beginner";
  benefit: string;
  breathCue: string;
  durationSec: number;
  image?: string;
  artworkKey?: YogaArtworkKey;
  steps: string[];
}

export const YOGA_POSES: YogaPose[] = [
  // ── Calm & Restorative ─────────────────────────────────────────────────────
  {
    id: "childs-pose",
    name: "Child's Pose",
    sanskrit: "Balasana",
    category: "restorative",
    focusArea: "Lower Back & Hips",
    level: "Gentle",
    benefit: "Calms the nervous system · Gently stretches lower back & hips",
    breathCue: "Breathe wide into your back ribs · slow 6-second exhales",
    durationSec: 60,
    image: yogaChildsPoseImg,
    steps: [
      "Kneel comfortably on a mat with big toes touching and knees slightly wide.",
      "Exhale slowly as you fold forward, resting your forehead onto the mat or a folded pillow.",
      "Extend your arms forward or alongside your body and let your shoulders soften.",
    ],
  },
  {
    id: "legs-up-wall",
    name: "Legs-Up-The-Wall",
    sanskrit: "Viparita Karani",
    category: "restorative",
    focusArea: "Legs & Nervous System",
    level: "Gentle",
    benefit: "Eases fatigue & heavy legs · Restores deep evening calm",
    breathCue: "Unforced nasal breathing · soften your jaw on every exhale",
    durationSec: 90,
    image: yogaLegsUpWallImg,
    steps: [
      "Sit sideways near a clear wall, then lie back gently as you swing your legs upward against the wall.",
      "Place a thin cushion beneath your head or lower back if that feels more comfortable.",
      "Rest your arms open with palms facing upward and breathe evenly without effort.",
    ],
  },
  {
    id: "seated-forward-fold",
    name: "Seated Forward Fold",
    sanskrit: "Paschimottanasana",
    category: "restorative",
    focusArea: "Hamstrings & Spine",
    level: "Gentle",
    benefit: "Quiets anxious thoughts · Lengthens hamstrings & lower back",
    breathCue: "Inhale to lengthen your spine · exhale to fold gently forward",
    durationSec: 60,
    image: yogaSeatedFoldImg,
    steps: [
      "Sit on the floor with both legs extended forward and a soft micro-bend in your knees if tight.",
      "Inhale to sit tall, then hinge calmly from your hips as you reach toward your shins or feet.",
      "Let your head hang softly without straining; stay relaxed for 6 to 8 slow breaths.",
    ],
  },
  {
    id: "supine-twist",
    name: "Supine Spinal Twist",
    sanskrit: "Supta Matsyendrasana",
    category: "restorative",
    focusArea: "Lower Back & Waist",
    level: "Gentle",
    benefit: "Unwinds deep back stiffness · Prepares the body for restful sleep",
    breathCue: "Keep both shoulder blades heavy as you exhale into the twist",
    durationSec: 60,
    image: yogaSupineTwistImg,
    steps: [
      "Lie comfortably on your back with arms extended wide in a relaxed T-shape.",
      "Hug your right knee toward your chest, then gently guide it across your body to the left.",
      "Hold for 30 seconds breathing slowly, then return to center and repeat on the other side.",
    ],
  },
  {
    id: "happy-baby",
    name: "Gentle Happy Baby & Knee Hug",
    sanskrit: "Ananda Balasana",
    category: "restorative",
    focusArea: "Inner Hips & Sacrum",
    level: "Gentle",
    benefit: "Releases stored emotional tension in hips · Soothes tired lower back",
    breathCue: "Soften your tailbone toward the mat · rock gently side to side on exhales",
    durationSec: 60,
    image: yogaHappyBabyStudioImg,
    steps: [
      "Lie on your back and draw both knees comfortably toward your outer ribcage.",
      "Hold your shins, ankles, or outer edges of your feet—whichever keeps your shoulders relaxed on the mat.",
      "Gently rock side to side like a cradle while keeping your neck long and jaw unclenched.",
    ],
  },
  {
    id: "reclined-butterfly",
    name: "Reclined Bound Angle",
    sanskrit: "Supta Baddha Konasana",
    category: "restorative",
    focusArea: "Hips, Belly & Heart",
    level: "Gentle",
    benefit: "Opens tight chest & pelvis · Deeply lowers heart rate before sleep",
    breathCue: "Rest one hand on heart, one on belly · feel your belly rise gently first",
    durationSec: 90,
    image: yogaReclinedButterflyImg,
    steps: [
      "Lie back comfortably and bring the soles of your feet together so your knees fall open gently.",
      "Tuck folded blankets or pillows under your outer thighs for effortless support.",
      "Place one palm over your heart and one on your lower belly, breathing slowly through your nose.",
    ],
  },
  {
    id: "corpse-pose",
    name: "Corpse Pose & Body Scan",
    sanskrit: "Savasana",
    category: "restorative",
    focusArea: "Full Nervous System",
    level: "Gentle",
    benefit: "Integrates movement & quiet · Signals deep physical safety",
    breathCue: "Release effort completely · let every exhale feel 10% heavier",
    durationSec: 120,
    image: yogaSavasanaStudioImg,
    steps: [
      "Lie flat on your back with feet falling naturally outward and arms resting slightly away from your sides, palms up.",
      "Scan slowly from forehead to jaw, shoulders, hands, belly, and toes—consciously softening each zone.",
      "Remain still and unhurried; when the timer chimes, wiggle your fingers and roll softly to one side.",
    ],
  },
  {
    id: "sphinx-pose",
    name: "Gentle Sphinx Pose",
    sanskrit: "Salamba Bhujangasana",
    category: "restorative",
    focusArea: "Lower Back & Collarbones",
    level: "Gentle",
    benefit: "Counteracts hours of hunched sitting · Comfortably opens the front chest",
    breathCue: "Draw your chest softly forward between your arms on every inhale",
    durationSec: 60,
    image: yogaSphinxStudioImg,
    steps: [
      "Lie on your stomach with legs relaxed hip-width apart and elbows stacked directly beneath your shoulders.",
      "Rest your forearms and palms flat on the mat, gently lifting your sternum without crunching your lower back.",
      "Keep your gaze soft ahead of your fingertips and soften your glutes as you breathe calmly.",
    ],
  },

  // ── Desk, Neck & Hips (Mobility) ───────────────────────────────────────────
  {
    id: "neck-release",
    name: "Neck & Shoulder Release",
    sanskrit: "Seated Side Stretch",
    category: "mobility",
    focusArea: "Neck & Upper Traps",
    level: "Gentle",
    benefit: "Relieves tension headaches · Eases screen & study stiffness",
    breathCue: "Inhale tall through your spine · exhale as your shoulder melts down",
    durationSec: 45,
    image: yogaNeckReleaseImg,
    steps: [
      "Sit tall in a chair or cross-legged with both shoulders dropped away from your ears.",
      "Gently tilt your right ear toward your right shoulder; rest your right hand lightly near your temple without pulling.",
      "Take four slow breaths, then switch smoothly to the opposite side.",
    ],
  },
  {
    id: "cat-cow",
    name: "Cat-Cow Flow",
    sanskrit: "Marjaryasana–Bitilasana",
    category: "mobility",
    focusArea: "Full Spine",
    level: "Gentle",
    benefit: "Releases spinal tension · Synchronizes breath with movement",
    breathCue: "Inhale belly soft (Cow) · exhale spine rounded (Cat)",
    durationSec: 60,
    image: yogaCatCowImg,
    steps: [
      "Begin on hands and knees with wrists under shoulders and knees under hips.",
      "Inhale to gently lower your belly and lift your gaze forward (Cow).",
      "Exhale to round your spine smoothly toward the ceiling and tuck your chin (Cat).",
    ],
  },
  {
    id: "butterfly-stretch",
    name: "Seated Butterfly Stretch",
    sanskrit: "Baddha Konasana",
    category: "mobility",
    focusArea: "Inner Hips & Pelvis",
    level: "Gentle",
    benefit: "Releases tight sitting hips · Grounds restless energy",
    breathCue: "Exhale softly to let your knees relax heavier toward the mat",
    durationSec: 60,
    image: yogaButterflyImg,
    steps: [
      "Sit tall with the soles of your feet pressed gently together and knees falling outward.",
      "Hold your ankles or feet lightly without forcing your knees down.",
      "Relax your jaw and shoulders, taking slow, steady belly breaths.",
    ],
  },
  {
    id: "shoulder-opener",
    name: "Chest Opener & Shoulder Reset",
    sanskrit: "Desk Posture Release",
    category: "mobility",
    focusArea: "Chest & Front Shoulders",
    level: "Gentle",
    benefit: "Reverses desk slouching · Creates space for fuller breathing",
    breathCue: "Inhale across your collarbones · exhale shoulder blades down",
    durationSec: 45,
    image: yogaShoulderOpenerImg,
    steps: [
      "Sit cross-legged or tall in your chair and roll your shoulders backward three slow times.",
      "Interlace your fingers gently behind your lower back (or hold a strap/towel) and draw your knuckles downward.",
      "Lift your sternum slightly without arching your neck, taking 5 deep open-chest breaths.",
    ],
  },
  {
    id: "thread-the-needle",
    name: "Thread the Needle",
    sanskrit: "Parsva Balasana",
    category: "mobility",
    focusArea: "Upper Back & Shoulder Blades",
    level: "Gentle",
    benefit: "Melts tight knots between shoulder blades · Unwinds upper spine",
    breathCue: "Breathe deeply into the space behind your shoulder blades on every inhale",
    durationSec: 60,
    image: yogaThreadNeedleImg,
    steps: [
      "Start on hands and knees; inhale to float your right arm slightly outward, then slide it smoothly under your left arm.",
      "Rest your right shoulder and right temple softly toward the mat or a thin pillow.",
      "Hold for 30 seconds breathing into your upper back, then gently switch to the left side.",
    ],
  },
  {
    id: "pigeon-pose",
    name: "Gentle Pigeon Pose",
    sanskrit: "Eka Pada Rajakapotasana",
    category: "mobility",
    focusArea: "Outer Hips & Glutes",
    level: "Beginner",
    benefit: "Deeply releases hip tightness · Relieves lower-back pulling from sitting",
    breathCue: "Exhale slowly into any sensation · never force or bounce",
    durationSec: 75,
    image: yogaPigeonPoseImg,
    steps: [
      "From hands and knees, slide your right knee forward behind your right wrist and angle your shin comfortably.",
      "Extend your left leg straight behind you and place a folded cushion beneath your right hip if needed.",
      "Stay upright on fingertips or rest on forearms for 35–40 seconds, then smoothly switch sides.",
    ],
  },
  {
    id: "eagle-arms",
    name: "Seated Eagle Arms",
    sanskrit: "Garudasana Arms",
    category: "mobility",
    focusArea: "Upper Back & Rotator Cuffs",
    level: "Gentle",
    benefit: "Instant desk-friendly tension release · Broadens tight upper back",
    breathCue: "Lift elbows slightly on inhale · soften shoulders away from ears on exhale",
    durationSec: 45,
    image: yogaEagleArmsStudioImg,
    steps: [
      "Sit tall in your chair or on the mat and sweep your right elbow snugly underneath your left elbow.",
      "Bring the backs of your hands together—or wrap your forearms fully so your palms meet lightly.",
      "Hold for 20 seconds breathing across your upper back, unwind gently, and cross the opposite arm underneath.",
    ],
  },
  {
    id: "figure-four",
    name: "Reclined Figure-Four Hip Release",
    sanskrit: "Supta Kapotasana",
    category: "mobility",
    focusArea: "Piriformis & Outer Hips",
    level: "Gentle",
    benefit: "Gentle alternative to Pigeon Pose · Soothes tight glutes & sciatic tension",
    breathCue: "Keep your head and shoulders heavy on the mat while breathing slowly",
    durationSec: 60,
    artworkKey: "figure-four",
    steps: [
      "Lie on your back with both knees bent and feet flat on the floor.",
      "Cross your right ankle gently over your left thigh, keeping your right foot lightly flexed.",
      "Leave your left foot down or clasp lightly behind your left thigh for 30 seconds, then switch legs.",
    ],
  },
  {
    id: "wrist-forearm",
    name: "Wrist & Forearm Desk Stretch",
    sanskrit: "Hand & Typing Reset",
    category: "mobility",
    focusArea: "Wrists, Hands & Forearms",
    level: "Gentle",
    benefit: "Relieves typing & phone strain · Restores comfortable hand circulation",
    breathCue: "Shake hands gently first · pair each gentle stretch with a slow exhale",
    durationSec: 45,
    artworkKey: "wrist-forearm",
    steps: [
      "Extend your right arm straight forward at shoulder height with palm facing away and fingers pointing up.",
      "With your left hand, draw your right fingertips gently back toward you for 10 seconds, then point fingers downward for 10 seconds.",
      "Circle both wrists slowly in each direction and repeat on your left arm.",
    ],
  },
  {
    id: "seated-twist",
    name: "Gentle Seated Spinal Twist",
    sanskrit: "Parivrtta Sukhasana",
    category: "mobility",
    focusArea: "Mid-Spine & Ribcage",
    level: "Gentle",
    benefit: "Refreshes stiff desk posture · Gently aids digestion & alertness",
    breathCue: "Inhale to grow tall through the crown · exhale to rotate a millimeter deeper",
    durationSec: 60,
    artworkKey: "seated-twist",
    steps: [
      "Sit comfortably cross-legged or toward the front edge of a sturdy chair with feet flat.",
      "Place your left hand lightly on your outer right knee and rest your right fingertips behind your hip.",
      "Twist smoothly from your mid-back for 30 seconds without straining your neck, then unwind and switch sides.",
    ],
  },
  {
    id: "ankle-toe-release",
    name: "Ankle Circles & Foot Grounding",
    sanskrit: "Goolf Chakra",
    category: "mobility",
    focusArea: "Ankles, Feet & Circulation",
    level: "Gentle",
    benefit: "Releases restless leg energy · Grounds anxious thoughts down into the body",
    breathCue: "Move slowly enough to feel every degree of the ankle circle",
    durationSec: 45,
    artworkKey: "ankle-toe-release",
    steps: [
      "Sit comfortably with legs extended slightly forward or seated in a chair with one foot lifted lightly.",
      "Trace 5 slow clockwise circles and 5 counterclockwise circles with your right ankle, then spread and curl your toes.",
      "Switch smoothly to your left ankle, noticing the warm grounded feeling in both feet.",
    ],
  },

  // ── Energy, Strength & Balance ─────────────────────────────────────────────
  {
    id: "downward-dog",
    name: "Downward-Facing Dog",
    sanskrit: "Adho Mukha Svanasana",
    category: "energy",
    focusArea: "Full Back Body & Shoulders",
    level: "Beginner",
    benefit: "Boosts gentle circulation · Lengthens calves, shoulders & spine",
    breathCue: "Press palms evenly into the mat · steady 4-count breaths",
    durationSec: 45,
    image: yogaDownwardDogImg,
    steps: [
      "Start on hands and knees, tuck your toes, and gently lift your hips upward into an inverted V.",
      "Keep a slight bend in your knees so your spine stays long and relaxed.",
      "Pedal one heel down at a time slowly to wake up stiff calves and ankles.",
    ],
  },
  {
    id: "cobra-pose",
    name: "Gentle Cobra Pose",
    sanskrit: "Bhujangasana",
    category: "energy",
    focusArea: "Upper Back & Heart Space",
    level: "Beginner",
    benefit: "Gently lifts low mood · Strengthens spine & opens the chest",
    breathCue: "Inhale to rise lightly · keep elbows soft and shoulders low",
    durationSec: 45,
    image: yogaCobraPoseImg,
    steps: [
      "Lie face down with the tops of your feet resting softly on the mat and palms beneath your shoulders.",
      "On an inhale, press gently through your hands to lift your chest a few inches off the mat.",
      "Keep your gaze soft ahead of you and lower down slowly on an exhale after 3–5 breaths.",
    ],
  },
  {
    id: "tree-pose",
    name: "Tree Pose Balance",
    sanskrit: "Vrksasana",
    category: "energy",
    focusArea: "Focus, Ankles & Core",
    level: "Beginner",
    benefit: "Anchors wandering thoughts · Builds calm physical steadiness",
    breathCue: "Fix your eyes on one still point · breathe evenly to balance",
    durationSec: 60,
    image: yogaTreePoseImg,
    steps: [
      "Stand tall with weight grounded into your left foot (touch a wall lightly if helpful).",
      "Place the sole of your right foot gently against your inner ankle or calf—never directly on the knee.",
      "Bring palms together at heart center for 30 seconds, then switch cleanly to the opposite leg.",
    ],
  },
  {
    id: "bridge-pose",
    name: "Gentle Bridge Pose",
    sanskrit: "Setu Bandhasana",
    category: "energy",
    focusArea: "Glutes, Lower Back & Chest",
    level: "Beginner",
    benefit: "Relieves midday sluggishness · Opens hip flexors & steadies mood",
    breathCue: "Inhale hips gently upward · exhale spine down vertebra by vertebra",
    durationSec: 60,
    image: yogaBridgePoseImg,
    steps: [
      "Lie on your back with knees bent, feet hip-width apart flat on the mat, and arms beside you.",
      "Press smoothly through your heels on an inhale to lift your hips into a comfortable bridge.",
      "Keep your neck neutral looking straight up, hold 5 calm breaths, then slowly roll down.",
    ],
  },
  {
    id: "warrior-two",
    name: "Warrior II Stance",
    sanskrit: "Virabhadrasana II",
    category: "energy",
    focusArea: "Legs, Hips & Confidence",
    level: "Beginner",
    benefit: "Cultivates steady personal strength · Opens hips & clears mental fog",
    breathCue: "Root firmly through both feet · soften your shoulders as you reach wide",
    durationSec: 60,
    image: yogaWarriorTwoImg,
    steps: [
      "Step your feet wide apart, turn your right toes straight forward, and angle your back foot slightly inward.",
      "Bend your front knee softly above your ankle and extend both arms parallel to the floor, gazing over your front fingertips.",
      "Hold for 30 steady seconds breathing smoothly, then turn your feet and repeat on the left side.",
    ],
  },
  {
    id: "low-lunge",
    name: "Low Lunge Hip Opener",
    sanskrit: "Anjaneyasana",
    category: "energy",
    focusArea: "Hip Flexors, Quads & Chest",
    level: "Beginner",
    benefit: "Releases tight sitting hip flexors · Gently energizes morning posture",
    breathCue: "Inhale fingertips lightly skyward · exhale hips softly forward",
    durationSec: 60,
    image: yogaLowLungeStudioImg,
    steps: [
      "From hands and knees, step your right foot forward between your hands and pad your back knee with a folded towel if needed.",
      "Stack your front knee over your ankle and lift your torso upright, resting hands on your thigh or reaching gently overhead.",
      "Breathe calmly for 30 seconds, then step back and repeat on your left leg.",
    ],
  },
  {
    id: "chair-pose",
    name: "Grounded Chair Pose",
    sanskrit: "Utkatasana",
    category: "energy",
    focusArea: "Thighs, Core & Grounding",
    level: "Beginner",
    benefit: "Burns off stagnant nervous energy · Builds warmth & steady focus",
    breathCue: "Keep weight in your heels · steady 4-count inhale and exhale",
    durationSec: 45,
    artworkKey: "chair-pose",
    steps: [
      "Stand with feet hip-width apart and toes pointing forward.",
      "Exhale as you sit your hips gently back as if hovering above a chair, keeping your knees aligned behind your toes.",
      "Reach arms forward at shoulder height or diagonally upward, hold 4–6 calm breaths, and stand tall slowly.",
    ],
  },

  // ── Somatic & Breath-Led Movement ──────────────────────────────────────────
  {
    id: "seated-side-bend",
    name: "Seated Side Rib Opener",
    sanskrit: "Parsva Sukhasana",
    category: "breathwork",
    focusArea: "Side Ribs & Diaphragm",
    level: "Gentle",
    benefit: "Creates space for deep breathing · Releases tight intercostal muscles",
    breathCue: "Direct each inhale right into the stretched side of your ribcage",
    durationSec: 60,
    image: yogaSideBendImg,
    steps: [
      "Sit cross-legged or in a chair, resting your right hand lightly beside your right hip.",
      "Inhale to sweep your left arm smoothly overhead, arching softly to the right while keeping both sit-bones grounded.",
      "Take 4 expansive breaths into your left ribs, then rise smoothly and stretch the opposite side.",
    ],
  },
  {
    id: "ragdoll-fold",
    name: "Standing Ragdoll Fold",
    sanskrit: "Uttanasana Variation",
    category: "breathwork",
    focusArea: "Spine, Neck & Hamstrings",
    level: "Gentle",
    benefit: "Decompresses the spine · Lets gravity drain mental overwhelm",
    breathCue: "Audible soft sigh out through the mouth · let your head nod 'yes' and 'no'",
    durationSec: 45,
    image: yogaRagdollStudioImg,
    steps: [
      "Stand with feet hip-width apart and bend your knees generously so your torso can rest easily toward your thighs.",
      "Fold forward slowly, clasp opposite elbows, and let the crown of your head hang completely heavy.",
      "Sway gently from side to side for 5 slow breaths, then roll up slowly one vertebra at a time.",
    ],
  },
  {
    id: "knees-to-chest",
    name: "Knees-to-Chest Breath Rock",
    sanskrit: "Apanasana",
    category: "breathwork",
    focusArea: "Sacrum, Belly & Vagus Nerve",
    level: "Gentle",
    benefit: "Calms racing thoughts quickly · Gently massages the lower back",
    breathCue: "Inhale knees drift slightly away · exhale draw knees gently closer",
    durationSec: 60,
    artworkKey: "knees-to-chest",
    steps: [
      "Lie on your back and hug both knees softly into your chest with hands resting on your shins.",
      "On each inhale let your arms straighten slightly as knees float away; on each exhale draw knees smoothly back in.",
      "Add slow side-to-side rocking to soothe tension across your lower back.",
    ],
  },
  {
    id: "sufi-grind",
    name: "Seated Spinal Circles",
    sanskrit: "Sufi Grind",
    category: "breathwork",
    focusArea: "Core, Pelvis & Breath Rhythm",
    level: "Gentle",
    benefit: "Unblocks stuck anxious tension · Gently massages abdominal organs",
    breathCue: "Inhale sweeping chest forward · exhale rounding smoothly back",
    durationSec: 60,
    artworkKey: "sufi-grind",
    steps: [
      "Sit comfortably cross-legged with both palms resting lightly on your knees.",
      "Begin tracing slow, unhurried circles with your ribcage—inhaling forward, exhaling as you round softly backward.",
      "Complete 6 slow circles clockwise, pause for one full breath at center, then trace 6 circles counterclockwise.",
    ],
  },
];

/**
 * Curated daily spotlight poses (all backed by full-bleed studio watercolor illustrations)
 * that rotate automatically each calendar day.
 */
export const DAILY_SPOTLIGHT_POSE_IDS = [
  "childs-pose",
  "cat-cow",
  "low-lunge",
  "seated-side-bend",
  "eagle-arms",
  "sphinx-pose",
  "ragdoll-fold",
  "downward-dog",
  "warrior-two",
  "happy-baby",
  "corpse-pose",
  "bridge-pose",
] as const;

export function getTodaysFeaturedPose(date: Date = new Date()): YogaPose {
  const dayIndex = Math.floor(date.getTime() / (24 * 60 * 60 * 1000));
  const id = DAILY_SPOTLIGHT_POSE_IDS[Math.abs(dayIndex) % DAILY_SPOTLIGHT_POSE_IDS.length];
  return YOGA_POSES.find((p) => p.id === id) ?? YOGA_POSES[0];
}

export interface GuidedRoutine {
  id: YogaRoutineId;
  label: string;
  durationNote: string;
  poseIds: string[];
}

export const GUIDED_ROUTINES: GuidedRoutine[] = [
  {
    id: "all",
    label: "All Poses & Exercises",
    durationNote: `${YOGA_POSES.length} guided practices`,
    poseIds: YOGA_POSES.map((p) => p.id),
  },
  {
    id: "desk",
    label: "Desk & Neck Relief",
    durationNote: "6 exercises · ~4.5 min",
    poseIds: [
      "neck-release",
      "eagle-arms",
      "shoulder-opener",
      "wrist-forearm",
      "seated-twist",
      "thread-the-needle",
    ],
  },
  {
    id: "sleep",
    label: "Evening Sleep Wind-Down",
    durationNote: "6 poses · ~7.5 min",
    poseIds: [
      "childs-pose",
      "seated-forward-fold",
      "happy-baby",
      "supine-twist",
      "reclined-butterfly",
      "legs-up-wall",
    ],
  },
  {
    id: "morning",
    label: "Morning Gentle Energy",
    durationNote: "6 poses · ~5.5 min",
    poseIds: [
      "cat-cow",
      "downward-dog",
      "low-lunge",
      "warrior-two",
      "cobra-pose",
      "tree-pose",
    ],
  },
  {
    id: "anxiety",
    label: "Anxiety & Somatic Reset",
    durationNote: "5 practices · ~5.5 min",
    poseIds: [
      "seated-side-bend",
      "sufi-grind",
      "ragdoll-fold",
      "knees-to-chest",
      "corpse-pose",
    ],
  },
  {
    id: "hips",
    label: "Deep Hip & Back Unwind",
    durationNote: "5 poses · ~5.5 min",
    poseIds: [
      "butterfly-stretch",
      "pigeon-pose",
      "figure-four",
      "sphinx-pose",
      "bridge-pose",
    ],
  },
];
