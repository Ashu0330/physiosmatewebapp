export interface ConditionCardData {
  id: string;
  title: string;
  description: string;
  category: 'Body Area' | 'Focus Area';
  subCategory: string;
  bgColor: string;
  accentColor: string;
  iconType: string;
  image: string;
  popularRank: number;
}

export interface FactItem {
  icon: string;
  text: string;
}

export interface CauseItem {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export interface AudienceItem {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export interface ClinicalInfoItem {
  title: string;
  desc: string;
  badge?: string;
}

export interface ConditionDetailData {
  id: string;
  title: string;
  tagline: string;
  image: string;
  overviewDescription: string;
  overviewQuote: string;
  quickFacts: FactItem[];
  causes: CauseItem[];
  whoCanGet: AudienceItem[];
  symptoms: ClinicalInfoItem[];
  treatments: ClinicalInfoItem[];
  prevention: ClinicalInfoItem[];
}

/** Master list of the 16 conditions featured in Explore Conditions. */
export const ALL_CONDITIONS: ConditionCardData[] = [
  {
    id: 'back-pain',
    title: 'Back Pain',
    description: 'Get relief from lower, upper or chronic back pain.',
    category: 'Body Area',
    subCategory: 'Back & Spine',
    bgColor: '#F0F6FC',
    accentColor: '#0284C7',
    iconType: 'back-pain',
    image: 'assets/images/conditions/back-pain.jpg',
    popularRank: 1,
  },
  {
    id: 'neck-pain',
    title: 'Neck Pain',
    description: 'Treat stiffness, tension and neck mobility issues.',
    category: 'Body Area',
    subCategory: 'Neck',
    bgColor: '#FFF5F5',
    accentColor: '#E11D48',
    iconType: 'neck-pain',
    image: 'assets/images/conditions/neck-pain.jpg',
    popularRank: 2,
  },
  {
    id: 'knee-pain',
    title: 'Knee Pain',
    description: 'Recover from injury, arthritis or post-surgical care.',
    category: 'Body Area',
    subCategory: 'Knee',
    bgColor: '#F4F0FB',
    accentColor: '#7C3AED',
    iconType: 'knee-pain',
    image: 'assets/images/conditions/knee-pain.jpg',
    popularRank: 3,
  },
  {
    id: 'shoulder-pain',
    title: 'Shoulder Pain',
    description: 'Find care for frozen shoulder, rotator cuff and more.',
    category: 'Body Area',
    subCategory: 'Shoulder',
    bgColor: '#FFF9EE',
    accentColor: '#D97706',
    iconType: 'shoulder-pain',
    image: 'assets/images/conditions/shoulder-pain.jpg',
    popularRank: 4,
  },
  {
    id: 'sports-injury',
    title: 'Sports Injury',
    description: 'Get back to your best with expert sports rehab.',
    category: 'Focus Area',
    subCategory: 'Sports Rehab',
    bgColor: '#F0FAF6',
    accentColor: '#10A896',
    iconType: 'sports-injury',
    image: 'assets/images/conditions/sports-injury.jpg',
    popularRank: 5,
  },
  {
    id: 'post-surgical-rehabilitation',
    title: 'Post-Surgical Rehabilitation',
    description: 'Recover faster with personalized physiotherapy.',
    category: 'Focus Area',
    subCategory: 'Post-Surgical Care',
    bgColor: '#FDF2F4',
    accentColor: '#DB2777',
    iconType: 'post-surgical',
    image: 'assets/images/conditions/post-surgical-rehabilitation.jpg',
    popularRank: 6,
  },
  {
    id: 'hip-pain',
    title: 'Hip Pain',
    description: 'Improve mobility and reduce hip discomfort.',
    category: 'Body Area',
    subCategory: 'Hip',
    bgColor: '#F0F7FD',
    accentColor: '#2563EB',
    iconType: 'hip-pain',
    image: 'assets/images/conditions/hip-pain.jpg',
    popularRank: 7,
  },
  {
    id: 'foot-ankle-pain',
    title: 'Foot & Ankle Pain',
    description: 'Treat sprains, fractures and chronic pain.',
    category: 'Body Area',
    subCategory: 'Foot & Ankle',
    bgColor: '#FFF6F0',
    accentColor: '#EA580C',
    iconType: 'ankle-pain',
    image: 'assets/images/conditions/foot-ankle-pain.jpg',
    popularRank: 8,
  },
  {
    id: 'hand-wrist-pain',
    title: 'Hand & Wrist Pain',
    description: 'Relief for strain, arthritis and repetitive stress.',
    category: 'Body Area',
    subCategory: 'Hand & Wrist',
    bgColor: '#FFF1F2',
    accentColor: '#E11D48',
    iconType: 'wrist-pain',
    image: 'assets/images/conditions/hand-wrist-pain.jpg',
    popularRank: 9,
  },
  {
    id: 'elbow-pain',
    title: 'Elbow Pain',
    description: "Manage tennis elbow, golfer's elbow and more.",
    category: 'Body Area',
    subCategory: 'Elbow',
    bgColor: '#FFF7ED',
    accentColor: '#C2410C',
    iconType: 'elbow-pain',
    image: 'assets/images/conditions/elbow-pain.jpg',
    popularRank: 10,
  },
  {
    id: 'womens-health',
    title: "Women's Health",
    description: 'Specialized care for pre & postnatal needs.',
    category: 'Focus Area',
    subCategory: "Women's Health",
    bgColor: '#FDF2F8',
    accentColor: '#9333EA',
    iconType: 'womens-health',
    image: 'assets/images/conditions/womens-health.jpg',
    popularRank: 11,
  },
  {
    id: 'pediatric-physiotherapy',
    title: 'Pediatric Physiotherapy',
    description: 'Support for developmental and movement concerns.',
    category: 'Focus Area',
    subCategory: 'Pediatric Care',
    bgColor: '#EFF6FF',
    accentColor: '#0284C7',
    iconType: 'pediatric',
    image: 'assets/images/conditions/pediatric-physiotherapy.jpg',
    popularRank: 12,
  },
  {
    id: 'geriatric-care',
    title: 'Geriatric Care',
    description: 'Stay active and independent at every age.',
    category: 'Focus Area',
    subCategory: 'Geriatric Care',
    bgColor: '#F0FDFA',
    accentColor: '#0D9488',
    iconType: 'geriatric',
    image: 'assets/images/conditions/geriatric-care.jpg',
    popularRank: 13,
  },
  {
    id: 'neurological-conditions',
    title: 'Neurological Conditions',
    description: "Care for stroke, Parkinson's disease and more.",
    category: 'Focus Area',
    subCategory: 'Neurological Conditions',
    bgColor: '#FAF5FF',
    accentColor: '#9333EA',
    iconType: 'neurological',
    image: 'assets/images/conditions/neurological-conditions.jpg',
    popularRank: 14,
  },
  {
    id: 'posture-correction',
    title: 'Posture Correction',
    description: 'Improve posture and prevent future pain.',
    category: 'Focus Area',
    subCategory: 'Posture Correction',
    bgColor: '#FEFCE8',
    accentColor: '#CA8A04',
    iconType: 'posture',
    image: 'assets/images/conditions/posture-correction.jpg',
    popularRank: 15,
  },
  {
    id: 'general-wellness',
    title: 'General Wellness',
    description: 'Stay healthy, active and pain-free.',
    category: 'Focus Area',
    subCategory: 'General Wellness',
    bgColor: '#F5F3FF',
    accentColor: '#6366F1',
    iconType: 'wellness',
    image: 'assets/images/conditions/general-wellness.jpg',
    popularRank: 16,
  },
];

/** Detailed clinical guide map keyed by canonical condition ID. */
export const CONDITIONS_DETAIL_DATA: Record<string, ConditionDetailData> = {
  'back-pain': {
    id: 'back-pain',
    title: 'Back Pain',
    tagline: 'Understand. Treat. Move Better.',
    image: 'assets/images/conditions/back-pain.jpg',
    overviewDescription:
      'Back pain refers to discomfort in the muscles, bones, nerves or other structures of the spine. It can range from a dull, constant ache to a sharp, sudden pain. Back pain can affect your daily activities, posture and overall quality of life.',
    overviewQuote:
      'With the right care and guidance, most back pain conditions can be effectively managed and improved through physiotherapy.',
    quickFacts: [
      { icon: 'stat', text: 'Affects 8 out of 10 people at some point in their life' },
      { icon: 'clock', text: 'Can be acute (short-term) or chronic (long-term)' },
      { icon: 'lightning', text: 'Often improves with targeted physiotherapy' },
      { icon: 'target', text: 'Early intervention prevents recurrence' },
    ],
    causes: [
      { id: 'posture', title: 'Poor Posture', desc: 'Prolonged sitting or slouched spinal alignment', icon: 'posture' },
      { id: 'strain', title: 'Muscle Strain', desc: 'Heavy lifting, overuse or sudden twists', icon: 'strain' },
      { id: 'injury', title: 'Sports & Falls', desc: 'Acute sprains or trauma to lumbar tissues', icon: 'injury' },
      { id: 'ageing', title: 'Ageing Discs', desc: 'Gradual wear and tear of spinal joints', icon: 'ageing' },
      { id: 'lifestyle', title: 'Lifestyle Factors', desc: 'Sedentary routine, weak core or excess load', icon: 'lifestyle' },
      { id: 'medical', title: 'Disc & Nerve Issues', desc: 'Slip disc, sciatica or facet arthritis', icon: 'medical' },
    ],
    whoCanGet: [
      { id: 'office', title: 'Office Workers', desc: 'Sitting for long hours', icon: 'laptop' },
      { id: 'athletes', title: 'Athletes', desc: 'High physical activity', icon: 'running' },
      { id: 'seniors', title: 'Older Adults', desc: 'Age-related disc changes', icon: 'elderly' },
      { id: 'post-op', title: 'Post-Surgery Patients', desc: 'During spinal recovery', icon: 'recovery' },
      { id: 'everyone', title: 'Everyone', desc: 'At any stage of life', icon: 'everyone' },
    ],
    symptoms: [
      {
        title: 'Persistent Dull Ache',
        desc: 'Continuous localized discomfort in the lower, middle, or upper back that worsens with sitting or prolonged standing.',
        badge: 'Common',
      },
      {
        title: 'Sharp, Shooting Pain',
        desc: 'Sudden spasms or nerve-related shooting pain extending into the buttocks, thighs, or legs (sciatica).',
        badge: 'Nerve-related',
      },
      {
        title: 'Stiffness & Restricted Range of Motion',
        desc: 'Difficulty bending forward, twisting the torso, or standing fully straight, especially in the morning.',
        badge: 'Mobility',
      },
      {
        title: 'Muscle Spasms & Tightness',
        desc: 'Involuntary paraspinal muscle tightness triggered by lifting or prolonged static posture.',
        badge: 'Muscular',
      },
    ],
    treatments: [
      {
        title: 'Targeted Manual Therapy & Mobilization',
        desc: 'Hands-on spinal joint mobilization and deep tissue release to relieve muscle guarding and restore segment motion.',
        badge: 'Hands-on',
      },
      {
        title: 'Core & Lumbar Spine Stabilization',
        desc: 'Graded strengthening focusing on deep spinal stabilizers (transversus abdominis, multifidus, and glutes).',
        badge: 'Active Rehab',
      },
      {
        title: 'Posture & Ergonomic Re-education',
        desc: 'Biomechanics adjustment for work desks, sitting habits, and safe lifting techniques to prevent flare-ups.',
        badge: 'Prevention',
      },
      {
        title: 'Pain Modalities & Electrotherapy',
        desc: 'Adjunct TENS neuromodulation, therapeutic ultrasound, and heat therapy for acute spasm relief.',
        badge: 'Symptom Relief',
      },
    ],
    prevention: [
      { title: 'Maintain Ergonomic Workspace', desc: 'Keep monitor at eye level, lumbar support in place, and feet flat on the floor.' },
      { title: 'Practice Safe Lifting Mechanics', desc: 'Bend your knees and keep heavy loads close to your torso instead of rounding the lower spine.' },
      { title: 'Take Micro-Breaks Every 45 Minutes', desc: 'Stand up, gently extend your back, and walk for 2 minutes to reduce disc pressure.' },
      { title: 'Build Daily Core & Hip Flexibility', desc: 'Gentle daily core and hamstring stretches keep pelvic alignment balanced.' },
    ],
  },

  'neck-pain': {
    id: 'neck-pain',
    title: 'Neck Pain',
    tagline: 'Relieve Stiffness. Restore Mobility. Live Pain-Free.',
    image: 'assets/images/conditions/neck-pain.jpg',
    overviewDescription:
      'Neck pain involves stiffness, soreness, or sharp discomfort in the cervical spine. Often triggered by prolonged screen time, poor sleep posture, or sudden strain, it can lead to tension headaches and radiating shoulder or arm pain.',
    overviewQuote:
      'Targeted cervical physiotherapy restores joint mobility, relieves muscle knots, and retrains healthy head-and-neck alignment.',
    quickFacts: [
      { icon: 'stat', text: 'Affects nearly 50% of desk workers every year' },
      { icon: 'clock', text: 'Frequently aggravated by forward "tech-neck" posture' },
      { icon: 'lightning', text: 'Highly responsive to manual cervical therapy' },
      { icon: 'target', text: 'Posture correction stops recurring tension headaches' },
    ],
    causes: [
      { id: 'screen-time', title: 'Tech Neck', desc: 'Forward head tilt over laptops & phones', icon: 'tech' },
      { id: 'sleep-position', title: 'Awkward Sleeping', desc: 'Unsupported pillow height or side angles', icon: 'posture' },
      { id: 'muscle-stress', title: 'Stress & Tension', desc: 'Tight upper trapezius from mental strain', icon: 'strain' },
      { id: 'whiplash', title: 'Whiplash & Trauma', desc: 'Sudden neck jerks or sports collisions', icon: 'injury' },
      { id: 'cervical-spondy', title: 'Cervical Spondylosis', desc: 'Age-related cervical disc degeneration', icon: 'ageing' },
      { id: 'pinched-nerve', title: 'Radiculopathy', desc: 'Pinched nerve causing radiating arm tingling', icon: 'neuro' },
    ],
    whoCanGet: [
      { id: 'desk-workers', title: 'Desk Workers', desc: 'Prolonged screen posture', icon: 'laptop' },
      { id: 'drivers', title: 'Commuters & Drivers', desc: 'Static neck focus & vibration', icon: 'commute' },
      { id: 'students', title: 'Students', desc: 'Heavy backpacks & study angle', icon: 'students' },
      { id: 'seniors', title: 'Older Adults', desc: 'Cervical arthritic stiffness', icon: 'elderly' },
      { id: 'everyone', title: 'Everyone', desc: 'Common across all lifestyles', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Stiffness & Restricted Rotation', desc: 'Difficulty turning the head smoothly while driving or looking sideways.', badge: 'Mobility' },
      { title: 'Cervicogenic Headaches', desc: 'Aching tension starting at the skull base and spreading to the temples or behind the eyes.', badge: 'Common' },
      { title: 'Radiating Shoulder & Arm Tingling', desc: 'Pins, needles, or shooting discomfort traveling into the upper shoulder or fingers.', badge: 'Nerve-related' },
      { title: 'Upper Trapezius Muscle Knots', desc: 'Tender tight bands across the top of the shoulders and neck.', badge: 'Muscular' },
    ],
    treatments: [
      { title: 'Cervical Joint Mobilization', desc: 'Gentle rhythmic mobilization of stiff cervical segments to ease rotation and pain.', badge: 'Hands-on' },
      { title: 'Deep Neck Flexor Strengthening', desc: 'Retraining chin-tuck stabilizers to take load off fatigued neck extensors.', badge: 'Active Rehab' },
      { title: 'Myofascial Trigger Point Release', desc: 'Releasing suboccipital, levator scapulae, and upper trapezius muscle tightness.', badge: 'Tissue Relief' },
      { title: 'Workstation Ergonomic Setup', desc: 'Optimizing monitor height, chair armrests, and cervical pillow alignment.', badge: 'Prevention' },
    ],
    prevention: [
      { title: 'Keep Screens at Eye Level', desc: 'Raise laptops and hold phones higher instead of dropping your chin toward your chest.' },
      { title: 'Use a Contoured Cervical Pillow', desc: 'Support the natural curve of your neck while sleeping on your back or side.' },
      { title: 'Hourly Shoulder Rolls & Chin Tucks', desc: 'Reset posture every hour with 5 slow chin tucks and shoulder blade squeezes.' },
      { title: 'Stay Hydrated & Manage Stress', desc: 'Mindful breathing lowers involuntary trapezius shrugging during busy workdays.' },
    ],
  },

  'knee-pain': {
    id: 'knee-pain',
    title: 'Knee Pain',
    tagline: 'Recover Strength. Walk Confidently. Stay Active.',
    image: 'assets/images/conditions/knee-pain.jpg',
    overviewDescription:
      'Knee pain affects walking, climbing stairs, squatting, and athletic performance. Causes range from ligament sprains and meniscus tears to osteoarthritis and patellofemoral tracking syndrome.',
    overviewQuote:
      'Strengthening the quadriceps and stabilizing hip rotators takes excessive mechanical load off the knee joint.',
    quickFacts: [
      { icon: 'stat', text: 'One of the most common joint complaints among active adults' },
      { icon: 'clock', text: 'Can start from acute sports twists or gradual cartilage wear' },
      { icon: 'lightning', text: 'Targeted physiotherapy frequently delays or avoids surgery' },
      { icon: 'target', text: 'Quad & glute strength protects cartilage from shear stress' },
    ],
    causes: [
      { id: 'ligament', title: 'Ligament Strain', desc: 'ACL, PCL or collateral ligament sprains', icon: 'injury' },
      { id: 'osteoarthritis', title: 'Osteoarthritis', desc: 'Gradual joint cartilage thinning', icon: 'ageing' },
      { id: 'patellar', title: "Runner's Knee", desc: 'Kneecap friction & tracking overload', icon: 'repetition' },
      { id: 'meniscus', title: 'Meniscus Tears', desc: 'Twisting injury to joint cushioning discs', icon: 'strain' },
      { id: 'weight', title: 'Joint Overload', desc: 'High repetitive impact or excess body load', icon: 'lifestyle' },
      { id: 'muscle-weakness', title: 'Muscle Imbalance', desc: 'Weak quads, hamstrings & hip stabilizers', icon: 'weakness' },
    ],
    whoCanGet: [
      { id: 'athletes', title: 'Athletes & Runners', desc: 'High impact & pivoting sports', icon: 'running' },
      { id: 'seniors', title: 'Older Adults', desc: 'Osteoarthritic joint wear', icon: 'elderly' },
      { id: 'stairs', title: 'Daily Commuters', desc: 'Frequent stairs & standing', icon: 'commute' },
      { id: 'post-surgery', title: 'Post-Op Knee Patients', desc: 'ACL or knee replacement rehab', icon: 'recovery' },
      { id: 'everyone', title: 'Everyone', desc: 'Joint strain can occur at any age', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Pain on Stairs or Squatting', desc: 'Sharp or aching pain around the kneecap when stepping down stairs or standing from a chair.', badge: 'Common' },
      { title: 'Swelling & Stiffness', desc: 'Noticeable puffiness, warmth, or tightness limiting full knee bend.', badge: 'Inflammatory' },
      { title: 'Clicking or Grinding Sensations', desc: 'Audible popping or rough crepitus during bending and straightening.', badge: 'Mechanical' },
      { title: 'Instability or Buckling', desc: 'Sensation that the knee may give way when pivoting or walking downhill.', badge: 'Ligament' },
    ],
    treatments: [
      { title: 'VMO & Quadriceps Strengthening', desc: 'Closed-chain exercises that keep the kneecap tracking smoothly in its groove.', badge: 'Active Rehab' },
      { title: 'Hip & Glute Stabilization', desc: 'Preventing inward knee collapse during walking, running, and stair descent.', badge: 'Biomechanics' },
      { title: 'Patellar Taping & Manual Mobilization', desc: 'Unloading irritated joint tissues and restoring pain-free flexion/extension.', badge: 'Hands-on' },
      { title: 'Balance & Gait Retraining', desc: 'Proprioceptive neuromuscular drills for safe stairs and return to sport.', badge: 'Functional' },
    ],
    prevention: [
      { title: 'Wear Supportive Footwear', desc: 'Replace worn-out running or walking shoes that fail to absorb ground shock.' },
      { title: 'Keep Healthy Joint Load', desc: 'Every kilogram reduced eases roughly 4 kilograms of compressive pressure across the knee.' },
      { title: 'Warm Up Before Activity', desc: 'Spend 5 minutes activating glutes and calves before running or gym sessions.' },
      { title: 'Cross-Train with Low-Impact Exercise', desc: 'Mix cycling or swimming alongside high-impact sports to protect cartilage.' },
    ],
  },

  'shoulder-pain': {
    id: 'shoulder-pain',
    title: 'Shoulder Pain',
    tagline: 'Restore Overhead Reach. Heal Tendons. Sleep Comfortably.',
    image: 'assets/images/conditions/shoulder-pain.jpg',
    overviewDescription:
      'The shoulder is the body’s most mobile ball-and-socket joint, relying heavily on rotator cuff muscles and scapular control for stability. Conditions like frozen shoulder, rotator cuff tendinopathy, and impingement make overhead reaching, dressing, or sleeping on the affected side painful.',
    overviewQuote:
      'Balanced rotator cuff activation and gentle capsule stretching restore smooth pain-free shoulder elevation.',
    quickFacts: [
      { icon: 'stat', text: 'Third most common musculoskeletal complaint seen in physiotherapy' },
      { icon: 'clock', text: 'Frozen shoulder stiffness progresses over predictable recovery phases' },
      { icon: 'lightning', text: 'Targeted rotator cuff rehab avoids unnecessary steroid cycles' },
      { icon: 'target', text: 'Scapular stability protects tendons from painful pinching' },
    ],
    causes: [
      { id: 'rotator-cuff', title: 'Rotator Cuff Strain', desc: 'Micro-tears or tendon overload during lifting', icon: 'strain' },
      { id: 'frozen-shoulder', title: 'Frozen Shoulder', desc: 'Joint capsule thickening & progressive stiffness', icon: 'ageing' },
      { id: 'impingement', title: 'Shoulder Impingement', desc: 'Tendon pinching during overhead arm motion', icon: 'repetition' },
      { id: 'posture-slouch', title: 'Rounded Shoulders', desc: 'Forward hunching narrows tendon space', icon: 'posture' },
      { id: 'dislocation-impact', title: 'Falls & Trauma', desc: 'AC joint sprains or instability after impact', icon: 'injury' },
      { id: 'calcific', title: 'Joint Inflammation', desc: 'Bursitis or arthritic wear in shoulder joint', icon: 'medical' },
    ],
    whoCanGet: [
      { id: 'overhead-athletes', title: 'Overhead Athletes', desc: 'Badminton, swimming & cricket players', icon: 'running' },
      { id: 'desk-workers', title: 'Office Workers', desc: 'Slouched typing & mouse overuse', icon: 'laptop' },
      { id: 'manual-trades', title: 'Painters & Trades', desc: 'Frequent overhead reaching', icon: 'manual' },
      { id: 'seniors', title: 'Adults 40–65+', desc: 'Higher risk of frozen shoulder', icon: 'elderly' },
      { id: 'recovery', title: 'Post-Fracture Care', desc: 'Stiffness after sling immobilization', icon: 'recovery' },
    ],
    symptoms: [
      { title: 'Pain When Lifting Arm Overhead', desc: 'Sharp catch along the outer arm when combing hair, reaching shelves, or putting on a shirt.', badge: 'Impingement' },
      { title: 'Night Pain on Affected Side', desc: 'Deep dull ache waking you up when rolling onto your painful shoulder.', badge: 'Common' },
      { title: 'Severe Stiffness in All Directions', desc: 'Difficulty reaching behind your back or rotating the arm outward cleanly.', badge: 'Frozen Shoulder' },
      { title: 'Weakness Carrying Loads', desc: 'Fatigue or trembling when holding a kettle, bag, or weight away from the body.', badge: 'Tendon' },
    ],
    treatments: [
      { title: 'Capsular Stretching & Joint Glides', desc: 'Graded glenohumeral mobilization to unlock stiff frozen shoulder capsules.', badge: 'Hands-on' },
      { title: 'Rotator Cuff & Scapular Rehab', desc: 'Progressive external rotation bands and lower trapezius strengthening.', badge: 'Active Rehab' },
      { title: 'Subacromial Decompression Drills', desc: 'Pendulum exercises and thoracic extension work to create healthy tendon space.', badge: 'Biomechanics' },
      { title: 'Soft Tissue Release & Electrotherapy', desc: 'Releasing tight pectoralis and deltoid trigger points with ultrasound/TENS.', badge: 'Symptom Relief' },
    ],
    prevention: [
      { title: 'Avoid Slouched Rounded Shoulders', desc: 'Pull shoulder blades gently back and down during computer work.' },
      { title: 'Strengthen Rotator Cuff Early', desc: 'Include light band external rotations before overhead gym workouts.' },
      { title: 'Never Force Through Sharp Catching Pain', desc: 'Adjust grip width and elbow angle instead of pushing heavy overhead lifts through impingement.' },
      { title: 'Keep Thoracic Spine Mobile', desc: 'Simple chest-opener stretches daily keep full overhead reach effortless.' },
    ],
  },

  'sports-injury': {
    id: 'sports-injury',
    title: 'Sports Injury',
    tagline: 'Heal Smarter. Rebuild Speed. Return Stronger.',
    image: 'assets/images/conditions/sports-injury.jpg',
    overviewDescription:
      'Sports injuries occur from sudden high-velocity twists, collisions, or repetitive training spikes across muscles, tendons, and ligaments. Common examples include ACL sprains, hamstring pulls, ankle twists, shin splints, and shoulder labral irritation.',
    overviewQuote:
      'Structured progressive loading and sport-specific drills bridge the gap between pain relief and safe match return.',
    quickFacts: [
      { icon: 'stat', text: 'Over 60% of sports setbacks stem from training load spikes' },
      { icon: 'clock', text: 'Early acute physiotherapy accelerates tissue healing timelines' },
      { icon: 'lightning', text: 'Targeted neuromuscular rehab cuts re-injury risk dramatically' },
      { icon: 'target', text: 'Objective strength milestones guide safe return to sport' },
    ],
    causes: [
      { id: 'warm-up-skip', title: 'Insufficient Warm-Up', desc: 'Cold stiff muscles loaded too abruptly', icon: 'lifestyle' },
      { id: 'training-spike', title: 'Overtraining Spikes', desc: 'Rapid jumps in mileage or intensity', icon: 'repetition' },
      { id: 'contact-twist', title: 'Sudden Cuts & Collisions', desc: 'Quick pivots stressing knee & ankle ligaments', icon: 'injury' },
      { id: 'muscle-fatigue', title: 'Fatigue & Imbalance', desc: 'Weak eccentric control late in games', icon: 'weakness' },
      { id: 'technique', title: 'Biomechanical Form', desc: 'Asymmetric landing or running mechanics', icon: 'posture' },
      { id: 'gear-surface', title: 'Footwear & Turf', desc: 'Worn shoes or uneven playing fields', icon: 'footwear' },
    ],
    whoCanGet: [
      { id: 'runners', title: 'Runners & Cyclists', desc: 'Endurance & repetitive load injuries', icon: 'running' },
      { id: 'team-players', title: 'Field & Court Players', desc: 'Football, badminton, cricket & tennis', icon: 'fitness' },
      { id: 'gym-goers', title: 'Strength Athletes', desc: 'Lifting strains & tendonitis', icon: 'manual' },
      { id: 'youth', title: 'Young Athletes', desc: 'Growth-plate & school sports care', icon: 'children' },
      { id: 'weekend', title: 'Weekend Warriors', desc: 'Casual matches without conditioning', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Sudden Sharp Muscle or Joint Pain', desc: 'Immediate pull, pop, or twinge stopping play during sprinting, jumping, or throwing.', badge: 'Acute' },
      { title: 'Swelling, Bruising & Warmth', desc: 'Rapid fluid accumulation and localized tenderness over strained ligaments or fibers.', badge: 'Inflammatory' },
      { title: 'Giving Way During Pivots', desc: 'Loss of joint confidence when cutting laterally or landing on one leg.', badge: 'Stability' },
      { title: 'Pain Warming Up Then Worsening', desc: 'Nagging tendon ache before exercise that throbs again afterward.', badge: 'Overuse' },
    ],
    treatments: [
      { title: 'Acute Swelling & Taping Care', desc: 'Protective kinesio/rigid taping, gentle compression, and early range restoration.', badge: 'Early Phase' },
      { title: 'Eccentric & Progressive Strength Rehab', desc: 'Rebuilding collagen alignment and high-force tendon tolerance safely.', badge: 'Strength' },
      { title: 'Plyometrics & Agility Training', desc: 'Landing mechanics, hopping stability, and multi-directional deceleration drills.', badge: 'Return to Play' },
      { title: 'Movement & Gait Video Analysis', desc: 'Correcting biomechanical bottlenecks to unlock faster pain-free performance.', badge: 'Performance' },
    ],
    prevention: [
      { title: 'Use a Dynamic 10-Minute Warm-Up', desc: 'Include leg swings, glute bridges, and gradual tempo strides before matches.' },
      { title: 'Follow the 10% Load Progression Rule', desc: 'Avoid jumping weekly running volume or lifting weights abruptly.' },
      { title: 'Train Single-Leg Balance & Hamstrings', desc: 'Eccentric hamstring and calf strength dramatically lower tear rates.' },
      { title: 'Prioritize Sleep & Recovery Days', desc: 'Micro-tears repair and adapt between hard sessions, not during them.' },
    ],
  },

  'post-surgical-rehabilitation': {
    id: 'post-surgical-rehabilitation',
    title: 'Post-Surgical Rehabilitation',
    tagline: 'Protected Healing. Restored Range. Full Independence.',
    image: 'assets/images/conditions/post-surgical-rehabilitation.jpg',
    overviewDescription:
      'Post-surgical rehabilitation guides your body safely from orthopedic, spinal, or ligament surgery back to daily independence. Structured protocols after knee replacement (TKR), ACL reconstruction, hip arthroplasty, rotator cuff repair, or spine surgery prevent stiffness, muscle wasting, and scar adhesions.',
    overviewQuote:
      'Consistent physician-aligned post-op physiotherapy turns a successful operation into lasting functional freedom.',
    quickFacts: [
      { icon: 'stat', text: 'Structured rehab improves long-term surgical outcomes significantly' },
      { icon: 'clock', text: 'Safe early mobilization often begins within 24–48 hours post-op' },
      { icon: 'lightning', text: 'Controlled drills prevent joint stiffness and blood clots' },
      { icon: 'target', text: 'Phased milestones protect healing grafts and surgical hardware' },
    ],
    causes: [
      { id: 'joint-replacement', title: 'Joint Replacements', desc: 'Total knee (TKR) & hip replacement recovery', icon: 'surgery' },
      { id: 'ligament-recon', title: 'Ligament Reconstruction', desc: 'ACL, meniscus or shoulder labral repair', icon: 'injury' },
      { id: 'spine-op', title: 'Spine Procedures', desc: 'Microdiscectomy, laminectomy or fusion', icon: 'medical' },
      { id: 'fracture-fixation', title: 'Fracture Fixation', desc: 'Plates, screws & cast-removal stiffness', icon: 'strain' },
      { id: 'immobilization', title: 'Muscle Deconditioning', desc: 'Post-operative weakness & swelling', icon: 'weakness' },
      { id: 'scar-tissue', title: 'Post-Op Scar Adhesion', desc: 'Tight fascia limiting full joint bend', icon: 'ageing' },
    ],
    whoCanGet: [
      { id: 'knee-hip-op', title: 'Joint Replacement Patients', desc: 'Knee & hip arthroplasty', icon: 'recovery' },
      { id: 'acl-athletes', title: 'Sports Surgery Patients', desc: 'ACL & rotator cuff repairs', icon: 'running' },
      { id: 'fracture-seniors', title: 'Older Fracture Patients', desc: 'Hip & wrist post-op mobility', icon: 'elderly' },
      { id: 'spine-patients', title: 'Spine Surgery Recovery', desc: 'Safe core & walking return', icon: 'laptop' },
      { id: 'all-postop', title: 'Post-Op Outpatients', desc: 'Home-visit or in-clinic care', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Joint Swelling & Post-Op Tightness', desc: 'Expected surgical edema and capsule stiffness restricting comfortable flexion or extension.', badge: 'Early Stage' },
      { title: 'Muscle Shutdown & Weakness', desc: 'Difficulty lifting a straight leg (quad lag) or elevating a repaired arm independently.', badge: 'Muscular' },
      { title: 'Fear of Weight-Bearing', desc: 'Hesitation walking without crutches or climbing stairs confidently.', badge: 'Gait' },
      { title: 'Scar Sensitivity & Pull', desc: 'Tight pulling sensation around healed incisions during movement.', badge: 'Tissue' },
    ],
    treatments: [
      { title: 'Gentle Range-of-Motion Progression', desc: 'Surgeon-protocol passive and assisted gliding to hit bending benchmarks safely.', badge: 'Phase 1' },
      { title: 'Swelling Control & Scar Mobilization', desc: 'Lymphatic elevation drills, ice protocols, and gentle incision-area release once healed.', badge: 'Recovery' },
      { title: 'Assistive Gait & Stair Retraining', desc: 'Smooth transition from walker or crutches to balanced independent walking.', badge: 'Mobility' },
      { title: 'Progressive Strength & Endurance', desc: 'Gradual closed-chain resistance restoring full confidence for work and sports.', badge: 'Phase 2–3' },
    ],
    prevention: [
      { title: 'Start Pre-Hab Before Scheduled Surgery', desc: 'Stronger muscles before an operation lead to noticeably smoother recovery afterward.' },
      { title: 'Respect Healing Timelines & Precautions', desc: 'Follow brace, weight-bearing, and bending guidelines set by your surgeon and physio.' },
      { title: 'Stay Consistent with Home Exercises', desc: 'Short, frequent daily mobility sets beat occasional intense workouts.' },
      { title: 'Elevate & Pump Ankles Regularly', desc: 'Keeps circulation brisk and helps clear stubborn post-op limb swelling.' },
    ],
  },

  'hip-pain': {
    id: 'hip-pain',
    title: 'Hip Pain',
    tagline: 'Unlock Mobility. Walk Smoothly. Protect Your Stride.',
    image: 'assets/images/conditions/hip-pain.jpg',
    overviewDescription:
      'Hip pain can originate inside the ball-and-socket joint, surrounding bursae, deep gluteal muscles, or be referred from the lower back. Common causes include trochanteric bursitis, hip osteoarthritis, femoroacetabular impingement (FAI), and piriformis tightness.',
    overviewQuote:
      'Strengthening the deep glutes and freeing tight hip capsules restores effortless striding and pain-free stairs.',
    quickFacts: [
      { icon: 'stat', text: 'Bears 3–5x body weight during brisk walking and stair climbing' },
      { icon: 'clock', text: 'Often develops gradually from prolonged sitting or gait shifts' },
      { icon: 'lightning', text: 'Glute medius strengthening relieves outer hip tenderness' },
      { icon: 'target', text: 'Early mobility care helps protect cartilage and ease back strain' },
    ],
    causes: [
      { id: 'bursitis', title: 'Trochanteric Bursitis', desc: 'Outer hip tendon & bursa irritation', icon: 'repetition' },
      { id: 'hip-oa', title: 'Hip Osteoarthritis', desc: 'Morning groin stiffness & cartilage wear', icon: 'ageing' },
      { id: 'fai', title: 'Hip Impingement', desc: 'Pinching deep in groin during deep squats', icon: 'injury' },
      { id: 'tight-flexors', title: 'Tight Hip Flexors', desc: 'Shortened front hip from prolonged desk sitting', icon: 'posture' },
      { id: 'glute-weak', title: 'Weak Glute Stabilizers', desc: 'Pelvic drop overloading hip tendons', icon: 'weakness' },
      { id: 'piriformis', title: 'Piriformis & Sciatic Tension', desc: 'Deep buttock spasm irritating nearby nerves', icon: 'neuro' },
    ],
    whoCanGet: [
      { id: 'runners', title: 'Runners & Hikers', desc: 'Outer hip IT-band & tendon strain', icon: 'running' },
      { id: 'seniors', title: 'Older Adults', desc: 'Age-related joint stiffness', icon: 'elderly' },
      { id: 'desk', title: 'Desk Professionals', desc: 'Tight hip flexors & glute weakness', icon: 'laptop' },
      { id: 'women', title: 'Women & Postnatal', desc: 'Wider pelvic mechanics & tendon load', icon: 'women' },
      { id: 'post-thr', title: 'Hip Surgery Patients', desc: 'Post-replacement strengthening', icon: 'recovery' },
    ],
    symptoms: [
      { title: 'Deep Groin or Outer Hip Ache', desc: 'Pain felt near the side bone when lying in bed or inside the groin fold when sitting.', badge: 'Common' },
      { title: 'Difficulty Putting on Socks or Shoes', desc: 'Stiffness blocking comfortable hip rotation and knee-to-chest bending.', badge: 'Mobility' },
      { title: 'Pain Getting Out of Cars or Low Chairs', desc: 'Sharp catch during initial weight-bearing after prolonged sitting.', badge: 'Joint' },
      { title: 'Limping or Stride Fatigue', desc: 'Waddling gait or tiring quickly during uphill walks.', badge: 'Gait' },
    ],
    treatments: [
      { title: 'Hip Joint Capsule Mobilization', desc: 'Gentle banded distractions and manual glides to free groin pinching.', badge: 'Hands-on' },
      { title: 'Gluteus Medius & Rotator Strength', desc: 'Targeted clamshells, side-stepping, and single-leg stability drills.', badge: 'Active Rehab' },
      { title: 'Hip Flexor & Piriformis Release', desc: 'Soft tissue work and controlled stretches to undo sitting stiffness.', badge: 'Flexibility' },
      { title: 'Running & Walking Mechanics Coaching', desc: 'Adjusting stride width and pelvic control to unload irritated bursae.', badge: 'Biomechanics' },
    ],
    prevention: [
      { title: 'Uncross Legs & Break Up Sitting', desc: 'Stand and stretch your hip flexors gently after every 45 minutes at a desk.' },
      { title: 'Sleep with a Pillow Between Knees', desc: 'Keeps the top hip neutral if outer hip tenderness wakes you up at night.' },
      { title: 'Keep Glutes Strong Twice Weekly', desc: 'Simple bridges and resistance-band walks shield the hip joint.' },
      { title: 'Progress Uphill & Speed Walks Gradually', desc: 'Sudden hill sprints often trigger outer hip tendon flare-ups.' },
    ],
  },

  'foot-ankle-pain': {
    id: 'foot-ankle-pain',
    title: 'Foot & Ankle Pain',
    tagline: 'Stabilize Every Step. Heal Sprains. Walk Without Pain.',
    image: 'assets/images/conditions/foot-ankle-pain.jpg',
    overviewDescription:
      'Your feet and ankles absorb your entire body weight with every step. Common conditions include lateral ankle sprains, plantar fasciitis (morning heel pain), Achilles tendinitis, flat-foot arch fatigue, and post-fracture ankle stiffness.',
    overviewQuote:
      'Rebuilding ankle proprioception and intrinsic foot strength restores spring, balance, and sprain protection.',
    quickFacts: [
      { icon: 'stat', text: 'Ankle sprains are the single most common sports joint injury' },
      { icon: 'clock', text: 'First-step morning heel pain is a hallmark of plantar fasciitis' },
      { icon: 'lightning', text: 'Balance training dramatically prevents repeat ankle rolls' },
      { icon: 'target', text: 'Progressive calf loading heals stubborn tendon pain' },
    ],
    causes: [
      { id: 'ankle-sprain', title: 'Ankle Twists & Sprains', desc: 'Overstretched lateral ligaments on uneven ground', icon: 'injury' },
      { id: 'plantar-fascia', title: 'Plantar Fasciitis', desc: 'Overloaded heel arch band from standing', icon: 'repetition' },
      { id: 'achilles', title: 'Achilles Tendonitis', desc: 'Tight calves overloading the back heel cord', icon: 'strain' },
      { id: 'footwear', title: 'Unsupportive Shoes', desc: 'Flat, tight or worn soles straining arches', icon: 'footwear' },
      { id: 'post-cast', title: 'Post-Fracture Stiffness', desc: 'Locked ankle bend after boot removal', icon: 'surgery' },
      { id: 'flat-arch', title: 'Arch Collapse & Pronation', desc: 'Weak foot muscles rolling inward', icon: 'weakness' },
    ],
    whoCanGet: [
      { id: 'runners', title: 'Runners & Walkers', desc: 'Achilles & heel overuse pain', icon: 'running' },
      { id: 'teachers-retail', title: 'Standing Professionals', desc: 'Long hours on hard floors', icon: 'manual' },
      { id: 'seniors', title: 'Older Adults', desc: 'Stiff ankles & balance risks', icon: 'elderly' },
      { id: 'court-sports', title: 'Court Athletes', desc: 'Jump-landing ankle sprains', icon: 'fitness' },
      { id: 'post-boot', title: 'Post-Cast Patients', desc: 'Restoring ankle flexibility', icon: 'recovery' },
    ],
    symptoms: [
      { title: 'Sharp First-Step Morning Heel Pain', desc: 'Stabbing arch or heel pain during the very first steps out of bed.', badge: 'Plantar' },
      { title: 'Swelling & Outer Ankle Tenderness', desc: 'Puffiness and pain bearing full weight after rolling an ankle.', badge: 'Sprain' },
      { title: 'Back-of-Heel Stiffness', desc: 'Pinched soreness along the Achilles tendon after rest or uphill walking.', badge: 'Tendon' },
      { title: 'Wobbly Balance on Uneven Ground', desc: 'Frequent ankle "giving way" on gravel, curbs, or stairs.', badge: 'Stability' },
    ],
    treatments: [
      { title: 'Ankle Joint Mobilization', desc: 'Restoring lost forward ankle bend (dorsiflexion) essential for squats and stairs.', badge: 'Hands-on' },
      { title: 'Calf & Plantar Slow Loading', desc: 'Isometric and eccentric heel-drop progressions to rebuild tendon resilience.', badge: 'Active Rehab' },
      { title: 'Proprioception & Balance Board Drills', desc: 'Retraining fast ankle nerve reflexes to stop recurring sprains.', badge: 'Stability' },
      { title: 'Arch Taping & Footwear Guidance', desc: 'Low-Dye taping and arch-support advice to offload sore plantar tissue.', badge: 'Support' },
    ],
    prevention: [
      { title: 'Stretch Calves Before Stepping Out of Bed', desc: 'Gentle ankle pumps and towel calf stretches ease morning heel tension.' },
      { title: 'Rotate Supportive Cushioned Shoes', desc: 'Avoid walking long hours barefoot on hard tile floors when heels are tender.' },
      { title: 'Practice Single-Leg Balance Daily', desc: 'Standing on one foot safely builds ankle stability for uneven paths.' },
      { title: 'Complete Full Sprain Rehab', desc: 'Do not stop physiotherapy just because swelling went down—rebuild balance first.' },
    ],
  },

  'hand-wrist-pain': {
    id: 'hand-wrist-pain',
    title: 'Hand & Wrist Pain',
    tagline: 'Precision Mobility. Calm Nerves. Pain-Free Grip.',
    image: 'assets/images/conditions/hand-wrist-pain.jpg',
    overviewDescription:
      'Intricate small joints, tendons, and nerves in the hand and wrist power everything from typing and cooking to lifting and writing. Common conditions include carpal tunnel syndrome, De Quervain’s thumb tenosynovitis, wrist sprains, trigger finger, and hand osteoarthritis.',
    overviewQuote:
      'Gentle tendon gliding, nerve flossing, and ergonomic wrist neutrality relieve compression without unnecessary surgery.',
    quickFacts: [
      { icon: 'stat', text: 'Repetitive typing and phone use drive rising wrist strain rates' },
      { icon: 'clock', text: 'Tingling thumb and fingers at night signals carpal tunnel compression' },
      { icon: 'lightning', text: 'Nerve glides & targeted splinting relieve early wrist compression' },
      { icon: 'target', text: 'Graded grip strengthening restores pain-free hand endurance' },
    ],
    causes: [
      { id: 'typing-mouse', title: 'Repetitive Keyboard Use', desc: 'Cocked wrists on desks or mobile texting', icon: 'tech' },
      { id: 'carpal-tunnel', title: 'Nerve Compression', desc: 'Median nerve squeeze in tight carpal tunnel', icon: 'neuro' },
      { id: 'thumb-tendon', title: 'De Quervain’s Strain', desc: 'Thumb tendon friction from lifting infants/phones', icon: 'repetition' },
      { id: 'fall-foosh', title: 'Outstretched Hand Falls', desc: 'TFCC wrist cartilage or fracture trauma', icon: 'injury' },
      { id: 'hand-arthritis', title: 'Small Joint Arthritis', desc: 'Morning finger & thumb base stiffness', icon: 'ageing' },
      { id: 'grip-overload', title: 'Grip Overuse', desc: 'Heavy tools, racket grip or kitchen strain', icon: 'strain' },
    ],
    whoCanGet: [
      { id: 'it-writers', title: 'Coders & Writers', desc: 'High-volume typing & mouse load', icon: 'laptop' },
      { id: 'new-moms', title: 'New Parents', desc: 'Thumb tendon strain cradling babies', icon: 'women' },
      { id: 'artisans', title: 'Chefs & Artisans', desc: 'Repetitive cutting & fine tools', icon: 'manual' },
      { id: 'seniors', title: 'Older Adults', desc: 'Thumb CMC & finger osteoarthritis', icon: 'elderly' },
      { id: 'athletes', title: 'Racket & Gym Athletes', desc: 'Wrist weight-bearing & grips', icon: 'fitness' },
    ],
    symptoms: [
      { title: 'Numbness or Pins & Needles in Fingers', desc: 'Tingling across thumb, index, and middle fingers, often worse at night.', badge: 'Nerve-related' },
      { title: 'Sharp Pain at Base of Thumb', desc: 'Twinge when pouring tea, wringing clothes, or gripping with thumb.', badge: 'Tendon' },
      { title: 'Morning Finger Locking or Stiffness', desc: 'Difficulty curling fingers smoothly into a full fist after waking.', badge: 'Joint' },
      { title: 'Weak Grip Turning Doorknobs or Jars', desc: 'Hand fatigue or dropping lightweight mugs unexpectedly.', badge: 'Functional' },
    ],
    treatments: [
      { title: 'Median & Tendon Gliding Drills', desc: 'Gentle friction-free sliding exercises to soothe irritated sheaths and nerves.', badge: 'Nerve & Tendon' },
      { title: 'Wrist & Carpal Joint Mobilization', desc: 'Specific small-bone glides easing stiff extension and post-cast pain.', badge: 'Hands-on' },
      { title: 'Putty & Graded Grip Conditioning', desc: 'Progressive finger dexterity and thumb stability strengthening.', badge: 'Strength' },
      { title: 'Night Splinting & Desk Ergonomics', desc: 'Neutral-wrist positioning and vertical mouse recommendations.', badge: 'Ergonomics' },
    ],
    prevention: [
      { title: 'Keep Wrists Floating & Neutral While Typing', desc: 'Avoid resting wrists bent sharply upward against hard desk edges.' },
      { title: 'Avoid Excessive One-Hand Thumb Scrolling', desc: 'Rest arms on a pillow or hold your phone with both hands.' },
      { title: 'Take 30-Second Finger Tendon Breaks', desc: 'Gently open, spread, and relax hands every half hour of continuous typing.' },
      { title: 'Use Neutral-Wrist Night Support When Tingly', desc: 'Keeps carpal tunnel pressure low while sleeping.' },
    ],
  },

  'elbow-pain': {
    id: 'elbow-pain',
    title: 'Elbow Pain',
    tagline: 'Calm Tendonitis. Rebuild Forearm Power. Grip Pain-Free.',
    image: 'assets/images/conditions/elbow-pain.jpg',
    overviewDescription:
      'Elbow pain most frequently stems from forearm tendon overload rather than the joint bone itself—classic examples being Tennis Elbow (outer elbow lateral epicondylitis), Golfer’s Elbow (inner elbow), cubital tunnel nerve tingling, and stiff post-fracture elbows.',
    overviewQuote:
      'Progressive eccentric forearm tendon loading stimulates true collagen healing where rest alone falls short.',
    quickFacts: [
      { icon: 'stat', text: 'Over 90% of tennis elbow cases occur in non-tennis players' },
      { icon: 'clock', text: 'Tendon recovery responds steadily over 6–12 weeks of loading' },
      { icon: 'lightning', text: 'Eccentric wrist exercises accelerate tendon collagen remodeling' },
      { icon: 'target', text: 'Checking neck and shoulder alignment prevents missed root causes' },
    ],
    causes: [
      { id: 'tennis-elbow', title: 'Lateral Epicondylitis', desc: 'Outer wrist-extensor tendon micro-overuse', icon: 'repetition' },
      { id: 'golfers-elbow', title: 'Medial Tendonitis', desc: 'Inner forearm flexor grip overload', icon: 'strain' },
      { id: 'mouse-keyboard', title: 'Mouse & Desk Overuse', desc: 'Sustained finger extension clicking', icon: 'tech' },
      { id: 'ulnar-nerve', title: 'Cubital Tunnel Irritation', desc: 'Leaning on bent elbows compressing nerve', icon: 'neuro' },
      { id: 'elbow-trauma', title: 'Fall or Post-Cast Stiffness', desc: 'Joint tightness after radial head fracture', icon: 'injury' },
      { id: 'shoulder-chain', title: 'Weak Shoulder Support', desc: 'Forearm overworking for weak upper arm', icon: 'weakness' },
    ],
    whoCanGet: [
      { id: 'racket-players', title: 'Racket & Golf Players', desc: 'Backhand & swing grip stress', icon: 'running' },
      { id: 'office-mouse', title: 'Computer Users', desc: 'Continuous mouse & laptop trackpad use', icon: 'laptop' },
      { id: 'trades', title: 'Carpenters & Cooks', desc: 'Repeated screwdriving & heavy pans', icon: 'manual' },
      { id: 'lifters', title: 'Gym Lifters', desc: 'Heavy curls, pull-ups & deadlifts', icon: 'fitness' },
      { id: 'post-injury', title: 'Post-Fracture Care', desc: 'Regaining full arm straightening', icon: 'recovery' },
    ],
    symptoms: [
      { title: 'Outer or Inner Elbow Burning', desc: 'Localized sharp ache directly over the outer or inner bony elbow bump.', badge: 'Tendonitis' },
      { title: 'Pain Lifting a Mug, Laptop or Handshake', desc: 'Weak or painful grip even on light everyday objects with straight elbow.', badge: 'Common' },
      { title: 'Morning Forearm Tightness', desc: 'Stiff forearm muscles easing slightly after warm water or light movement.', badge: 'Muscular' },
      { title: 'Ring & Little Finger Tingling', desc: 'Electric tingling running from inner elbow when keeping arm bent long.', badge: 'Ulnar Nerve' },
    ],
    treatments: [
      { title: 'Eccentric Forearm Tendon Loading', desc: 'Slow controlled wrist lowering drills proven to remodel damaged tendon fibers.', badge: 'Gold Standard' },
      { title: 'Deep Friction & Myofascial Release', desc: 'Breaking down tight extensor muscle bellies and improving local circulation.', badge: 'Hands-on' },
      { title: 'Elbow & Radial Head Mobilization', desc: 'Gentle movement-with-mobilization (MWM) glides for instant grip comfort.', badge: 'Manual Therapy' },
      { title: 'Bracing & Kinetic Chain Strengthening', desc: 'Short-term counterforce strap guidance paired with shoulder cuff training.', badge: 'Support' },
    ],
    prevention: [
      { title: 'Lift Objects Palm-Up When Flare-Ups Hit', desc: 'Supinated grips take load off strained outer tennis-elbow tendons.' },
      { title: 'Use Cushioned Ergonomic Grips', desc: 'Slightly thicker tool or racket handles lower peak forearm squeeze force.' },
      { title: 'Avoid Resting Elbows on Hard Desks', desc: 'Protects the sensitive ulnar nerve along your inner elbow groove.' },
      { title: 'Warm Up Forearms Before Upper-Body Lifts', desc: 'Light wrist circles and curls prepare tendon blood flow before heavy sets.' },
    ],
  },

  'womens-health': {
    id: 'womens-health',
    title: "Women's Health",
    tagline: 'Compassionate Care. Core Restoration. Every Stage Supported.',
    image: 'assets/images/conditions/womens-health.jpg',
    overviewDescription:
      'Women’s health physiotherapy offers specialized, respectful care across pregnancy, postpartum recovery, pelvic floor dysfunction, diastasis recti, and menopause bone health—addressing pelvic pain, bladder control, and core stability non-invasively.',
    overviewQuote:
      'Rebuilding deep core breath coordination and pelvic floor strength restores lifelong confidence at every stage of womanhood.',
    quickFacts: [
      { icon: 'stat', text: '1 in 3 women experience pelvic floor symptoms after childbirth' },
      { icon: 'clock', text: 'Safe prenatal and postnatal physio relieves back and pelvic pain quickly' },
      { icon: 'lightning', text: 'Targeted pelvic floor training solves stress leakage in most cases' },
      { icon: 'target', text: 'Weight-bearing bone exercises protect spine density after menopause' },
    ],
    causes: [
      { id: 'pregnancy-load', title: 'Pregnancy Posture Shifts', desc: 'Ligament laxity & growing belly altering spine curve', icon: 'pregnancy' },
      { id: 'postpartum-core', title: 'Postpartum Core Changes', desc: 'Diastasis recti separation & C-section healing', icon: 'surgery' },
      { id: 'pelvic-floor', title: 'Pelvic Floor Dysfunction', desc: 'Weak or overly tight deep pelvic muscles', icon: 'weakness' },
      { id: 'feeding-posture', title: 'Baby Feeding & Lifting Strain', desc: 'Repeated neck, wrist & lower-back cradling', icon: 'posture' },
      { id: 'hormonal', title: 'Menopause & Hormonal Shifts', desc: 'Joint achiness & reduced bone density', icon: 'ageing' },
      { id: 'endometriosis', title: 'Chronic Pelvic Tension', desc: 'Muscle guarding from endometriosis or pelvic pain', icon: 'medical' },
    ],
    whoCanGet: [
      { id: 'expectant', title: 'Expectant Mothers', desc: 'Sciatica, SPD & rib-cage relief', icon: 'women' },
      { id: 'postnatal', title: 'New Mothers', desc: 'Core, C-section scar & pelvic rehab', icon: 'recovery' },
      { id: 'active-women', title: 'Active Women & Athletes', desc: 'Leak-free jumping & running return', icon: 'running' },
      { id: 'midlife', title: 'Menopause & 45+ Care', desc: 'Bone-loading strength & balance', icon: 'elderly' },
      { id: 'desk-women', title: 'All Women', desc: 'Pelvic comfort & posture care', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Pregnancy Lower Back or Pubic Pain', desc: 'Sharp catch near the tailbone or front pelvis when rolling in bed or walking.', badge: 'Prenatal' },
      { title: 'Abdominal Separation or Doming', desc: 'Soft central belly gap (diastasis recti) bulging during sit-ups or lifting.', badge: 'Postpartum' },
      { title: 'Bladder Leakage on Coughing or Exercise', desc: 'Involuntary stress leaks while sneezing, laughing, or jogging.', badge: 'Pelvic Floor' },
      { title: 'Pelvic Heaviness or Lower-Back Fatigue', desc: 'Dragging pelvic pressure after long standing or carrying children.', badge: 'Support' },
    ],
    treatments: [
      { title: 'Pelvic Floor Muscle Coordination', desc: 'Learning both accurate contraction and full relaxation synchronized with breathing.', badge: 'Specialized' },
      { title: 'Diastasis Recti Core Rebuilding', desc: 'Safe deep transversus abdominis drills closing functional abdominal gaps.', badge: 'Postnatal' },
      { title: 'Pregnancy Comfort & Pelvic Belts', desc: 'Manual sacral mobilization and ergonomic baby-care feeding posture coaching.', badge: 'Prenatal' },
      { title: 'Osteoporosis Bone-Safe Resistance', desc: 'Progressive spine-safe strength and balance plans for healthy aging.', badge: 'Bone Health' },
    ],
    prevention: [
      { title: 'Coordinate Breath Before Lifting', desc: 'Exhale gently and lift your pelvic floor slightly before picking up your toddler or groceries.' },
      { title: 'Support Posture While Feeding', desc: 'Bring baby up on cushions rather than rounding your upper back downward.' },
      { title: 'Gradually Return to Running Postpartum', desc: 'Rebuild baseline core and single-leg strength before resuming high impact.' },
      { title: 'Include Two Weekly Strength Sessions', desc: 'Healthy muscle tension stimulates lifelong bone strength.' },
    ],
  },

  'pediatric-physiotherapy': {
    id: 'pediatric-physiotherapy',
    title: 'Pediatric Physiotherapy',
    tagline: 'Playful Progress. Confident Milestones. Bright Futures.',
    image: 'assets/images/conditions/pediatric-physiotherapy.jpg',
    overviewDescription:
      'Pediatric physiotherapy helps infants, toddlers, children, and teens build strength, balance, coordination, and posture through fun, age-appropriate play—supporting developmental milestones, torticollis, toe-walking, sports injuries, and neurological needs.',
    overviewQuote:
      'Through joyful play-based therapy, children gain strength, motor confidence, and independence naturally.',
    quickFacts: [
      { icon: 'stat', text: 'Early intervention during infancy harnesses peak brain plasticity' },
      { icon: 'clock', text: 'Play-centered sessions keep kids happily motivated and engaged' },
      { icon: 'lightning', text: 'Addresses flat-head, torticollis, toe-walking, and gross motor delays' },
      { icon: 'target', text: 'Empowers parents with easy daily home play routines' },
    ],
    causes: [
      { id: 'torticollis', title: 'Infant Neck Tightness', desc: 'Congenital torticollis favoring one head turn', icon: 'posture' },
      { id: 'motor-delay', title: 'Delayed Motor Milestones', desc: 'Late rolling, sitting, crawling or walking', icon: 'growth' },
      { id: 'toe-walking', title: 'Gait & Calf Tightness', desc: 'Habitual toe-walking or flat-foot coordination', icon: 'footwear' },
      { id: 'neuro-child', title: 'Developmental & Neuro Conditions', desc: 'Cerebral palsy, spina bifida or low tone', icon: 'neuro' },
      { id: 'growth-sports', title: 'Growing Pains & Sports Strain', desc: 'Osgood-Schlatter knee or Sever’s heel pain', icon: 'injury' },
      { id: 'posture-bags', title: 'School Backpack Strain', desc: 'Growing spine posture & heavy bags', icon: 'strain' },
    ],
    whoCanGet: [
      { id: 'infants', title: 'Infants & Babies', desc: 'Tummy-time & head-turn symmetry', icon: 'children' },
      { id: 'toddlers', title: 'Toddlers', desc: 'First steps, balance & coordination', icon: 'children' },
      { id: 'school-kids', title: 'School-Age Children', desc: 'Playground agility & posture habits', icon: 'students' },
      { id: 'youth-athletes', title: 'Teen Athletes', desc: 'Growth-spurt knee & ankle care', icon: 'running' },
      { id: 'special-needs', title: 'Developmental Support', desc: 'Ongoing adaptive mobility plans', icon: 'recovery' },
    ],
    symptoms: [
      { title: 'Consistent Head Tilt to One Side', desc: 'Baby prefers nursing or looking over only one shoulder during tummy time.', badge: 'Infants' },
      { title: 'Missed Crawling or Walking Milestones', desc: 'Scooting asymmetrically, low muscle tone, or frequent falls compared to peers.', badge: 'Milestones' },
      { title: 'Persistent Walking on Tiptoes', desc: 'Heels rarely touching the floor during running or standing.', badge: 'Gait' },
      { title: 'Clumsiness or Fatigue in Play', desc: 'Struggling with stairs, jumping, ball skills, or posture at desks.', badge: 'Coordination' },
    ],
    treatments: [
      { title: 'Play-Based Gross Motor Facilitation', desc: 'Obstacle courses, therapy balls, and balance games targeting core strength.', badge: 'Child-Friendly' },
      { title: 'Gentle Infant Stretches & Tummy Time', desc: 'Soothing neck positioning and symmetry play for babies with torticollis.', badge: 'Infancy' },
      { title: 'Gait Training & Orthotic Advice', desc: 'Heel-strike walking cues, calf stretches, and supportive footwear selection.', badge: 'Mobility' },
      { title: 'Parent & Caregiver Home Coaching', desc: 'Integrating therapeutic stretches smoothly into diaper, floor-play, and story times.', badge: 'Family Care' },
    ],
    prevention: [
      { title: 'Provide Supervised Daily Floor Tummy Time', desc: 'Builds neck, shoulder, and core strength naturally from early weeks.' },
      { title: 'Encourage Barefoot Play on Varied Safe Surfaces', desc: 'Stimulates healthy foot arch muscles and balance reflexes.' },
      { title: 'Fit Two-Strap School Backpacks Properly', desc: 'Keep bag weight balanced high above the waist, never dangling off one shoulder.' },
      { title: 'Support Cross-Body Active Play', desc: 'Climbing, swimming, and ball tosses develop balanced coordination smoothly.' },
    ],
  },

  'geriatric-care': {
    id: 'geriatric-care',
    title: 'Geriatric Care',
    tagline: 'Stay Steady. Stay Independent. Move With Joy.',
    image: 'assets/images/conditions/geriatric-care.jpg',
    overviewDescription:
      'Geriatric physiotherapy helps older adults preserve muscle strength, joint mobility, cardiorespiratory endurance, and balance so they can live safely and independently at home—preventing falls and managing arthritis, osteoporosis, and post-hospital recovery.',
    overviewQuote:
      'Age should never stop purposeful movement—safe guided strength and balance exercises add vibrant life to every year.',
    quickFacts: [
      { icon: 'stat', text: 'Targeted balance and leg strength reduce senior fall risk by up to 40%' },
      { icon: 'clock', text: 'Gentle progressive sessions adapt comfortably to your pace and energy' },
      { icon: 'lightning', text: 'Keeps arthritic joints lubricated and morning stiffness manageable' },
      { icon: 'target', text: 'Supports confident stairs, walks, and daily independence at home' },
    ],
    causes: [
      { id: 'sarcopenia', title: 'Age-Related Muscle Loss', desc: 'Gradual loss of leg and grip strength', icon: 'weakness' },
      { id: 'osteoarthritis-sr', title: 'Joint Arthritis', desc: 'Wear in knees, hips, hands & spine', icon: 'ageing' },
      { id: 'balance-decline', title: 'Balance & Reflex Changes', desc: 'Reduced inner-ear & ankle reaction speed', icon: 'lifestyle' },
      { id: 'osteoporosis', title: 'Bone Thinning', desc: 'Fragile vertebrae or hip fracture risk', icon: 'medical' },
      { id: 'post-illness', title: 'Post-Hospital Weakness', desc: 'Deconditioning after bed rest or fever', icon: 'surgery' },
      { id: 'post-fall', title: 'Fear After Stumbles', desc: 'Stiff cautious walking lowering activity', icon: 'injury' },
    ],
    whoCanGet: [
      { id: 'active-seniors', title: 'Older Adults 60+', desc: 'Keeping stamina & joint ease', icon: 'elderly' },
      { id: 'fall-risk', title: 'Fall-Prone Seniors', desc: 'Steadiness on stairs & bathrooms', icon: 'elderly' },
      { id: 'arthritis-sr', title: 'Arthritis Management', desc: 'Gentle joint comfort plans', icon: 'recovery' },
      { id: 'homebound', title: 'Home-Care Patients', desc: 'Convenient bedside or living-room visits', icon: 'everyone' },
      { id: 'caregivers', title: 'Supported Families', desc: 'Safe transfer training for helpers', icon: 'manual' },
    ],
    symptoms: [
      { title: 'Difficulty Standing Up From Low Chairs', desc: 'Needing arm pushes or multiple tries to rise from sofas or beds.', badge: 'Strength' },
      { title: 'Unsteady Turning or Narrow Walk', desc: 'Holding furniture, walls, or family arms while moving around rooms.', badge: 'Balance' },
      { title: 'Morning Joint Stiffness', desc: 'Takes 20–30 minutes for knees, hips, or fingers to loosen up.', badge: 'Arthritis' },
      { title: 'Quick Fatigue on Short Walks', desc: 'Shortness of breath or heavy legs halfway across parks or shops.', badge: 'Endurance' },
    ],
    treatments: [
      { title: 'Functional Chair-to-Stand & Leg Strength', desc: 'Safe resistance band and sit-to-stand drills powering everyday independence.', badge: 'Strength' },
      { title: 'Multi-Directional Fall Prevention', desc: 'Heel-to-toe, stepping, and dual-task balance training with safe supervision.', badge: 'Safety' },
      { title: 'Gentle Arthritis Range Maintenance', desc: 'Low-load joint glides and heat therapy to keep movements smooth.', badge: 'Comfort' },
      { title: 'Walker & Home Hazard Guidance', desc: 'Fitting walking sticks/walkers properly and spotting home trip risks.', badge: 'Home Safety' },
    ],
    prevention: [
      { title: 'Walk & Stand Regularly Every Day', desc: 'Short 10-minute gentle strolls preserve stamina better than total rest.' },
      { title: 'Wear Non-Slip Closed Heel Footwear', desc: 'Avoid loose backless slippers on smooth bedroom or bathroom floors.' },
      { title: 'Keep Hallways Bright & Rug-Free', desc: 'Good lighting and clear floors eliminate the top household trip hazards.' },
      { title: 'Practice Seated Ankle & Leg Pumps Daily', desc: 'Keeps circulation strong and feet responsive before standing up.' },
    ],
  },

  'neurological-conditions': {
    id: 'neurological-conditions',
    title: 'Neurological Conditions',
    tagline: 'Rewire Pathways. Restore Coordination. Reclaim Control.',
    image: 'assets/images/conditions/neurological-conditions.jpg',
    overviewDescription:
      'Neurological physiotherapy focuses on restoring movement, balance, and functional independence after conditions affecting the brain, spinal cord, or peripheral nerves—including stroke recovery, Parkinson’s disease, multiple sclerosis, Bell’s palsy, spinal cord injury, and nerve palsy.',
    overviewQuote:
      'Through neuroplasticity—consistent, goal-directed movement repetition—the nervous system learns new pathways to adapt and recover.',
    quickFacts: [
      { icon: 'stat', text: 'Repetitive task-specific practice stimulates brain neuroplasticity' },
      { icon: 'clock', text: 'Early structured neuro-rehab maximizes long-term motor recovery' },
      { icon: 'lightning', text: 'Cueing strategies dramatically improve Parkinson’s stride & freezing' },
      { icon: 'target', text: 'Customized plans prevent muscle contractures and shoulder subluxation' },
    ],
    causes: [
      { id: 'stroke', title: 'Stroke (CVA)', desc: 'One-sided limb weakness or coordination loss', icon: 'neuro' },
      { id: 'parkinsons', title: "Parkinson's Disease", desc: 'Shuffling steps, rigidity & tremor fatigue', icon: 'ageing' },
      { id: 'spinal-cord', title: 'Spinal Nerve Injury', desc: 'Altered limb signal transmission & tone', icon: 'medical' },
      { id: 'bells-neuro', title: "Peripheral & Bell's Palsy", desc: 'Focal nerve inflammation or drop foot', icon: 'strain' },
      { id: 'balance-vestib', title: 'Vestibular & Balance Disorders', desc: 'Vertigo, dizziness & spatial unsteadiness', icon: 'lifestyle' },
      { id: 'disuse-spasm', title: 'Spasticity & Deconditioning', desc: 'Muscle stiffness limiting functional reach', icon: 'weakness' },
    ],
    whoCanGet: [
      { id: 'stroke-survivors', title: 'Stroke Survivors', desc: 'Arm reach, gait & sitting balance', icon: 'recovery' },
      { id: 'parkinsons-patients', title: "Parkinson's Patients", desc: 'Stride amplitude & posture cueing', icon: 'elderly' },
      { id: 'nerve-palsy', title: 'Nerve Injury Care', desc: 'Foot drop, facial or wrist palsy', icon: 'laptop' },
      { id: 'vertigo', title: 'Vertigo & Ataxia', desc: 'Gaze stability & steady walking', icon: 'fitness' },
      { id: 'families', title: 'Home-Support Care', desc: 'Guided daily mobility routines', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Arm, Hand or Leg Weakness', desc: 'Heaviness or reduced grip/foot clearance on one or both sides.', badge: 'Motor' },
      { title: 'Shuffling Gait, Freezing or Foot Drop', desc: 'Toes catching on rugs or difficulty starting/turning steps smoothly.', badge: 'Gait' },
      { title: 'Muscle Spasticity & Stiffness', desc: 'Tight resistance making elbow straightening or ankle flex challenging.', badge: 'Tone' },
      { title: 'Dizziness or Loss of Balance', desc: 'Room-spinning vertigo or veering to one side while standing.', badge: 'Vestibular' },
    ],
    treatments: [
      { title: 'Task-Oriented Neuroplasticity Training', desc: 'Meaningful repetitive reaching, grasping, and sit-to-stand motor relearning.', badge: 'Brain Rewiring' },
      { title: 'Gait Re-education & Cueing Therapy', desc: 'Visual/rhythmic stepping drills improving stride length and speed safely.', badge: 'Parkinson’s & Stroke' },
      { title: 'Spasticity Stretching & Tone Management', desc: 'Sustained gentle positioning, weight-bearing, and splinting guidance.', badge: 'Tone Control' },
      { title: 'Vestibular & Core Balance Rehab', desc: 'Canalith repositioning and gaze-stabilization maneuvers for dizziness.', badge: 'Balance' },
    ],
    prevention: [
      { title: 'Practice Short Daily Movement Tasks', desc: 'Frequent focused repetition drives stronger neural pathway recovery.' },
      { title: 'Use Visual Floor Lines or Metronome Rhythm', desc: 'External visual and audio cues break freezing episodes confidently.' },
      { title: 'Stretch Tight Flexors & Support Weak Shoulders', desc: 'Proper pillow support prevents secondary joint stiffness.' },
      { title: 'Partner Safely During Home Transitions', desc: 'Use sturdy grab bars and clear paths while building confidence.' },
    ],
  },

  'posture-correction': {
    id: 'posture-correction',
    title: 'Posture Correction',
    tagline: 'Align Your Spine. Move Efficiently. Prevent Chronic Ache.',
    image: 'assets/images/conditions/posture-correction.jpg',
    overviewDescription:
      'Posture correction addresses muscular imbalances and structural habits—such as forward head posture, rounded upper back (thoracic kyphosis), pelvic tilt, and mild functional scoliosis—that fatigue neck, mid-back, and lower-back tissues over long workdays.',
    overviewQuote:
      'Great posture isn’t rigid military stiffness—it’s effortless, balanced alignment supported by resilient core endurance.',
    quickFacts: [
      { icon: 'stat', text: 'Forward head tilt multiplies cervical spine load up to 4–5x' },
      { icon: 'clock', text: 'Ergonomic adjustments combined with strength yield relief in weeks' },
      { icon: 'lightning', text: 'Strengthening upper-back stabilizers resets slumped shoulders automatically' },
      { icon: 'target', text: 'Dynamic movement variety protects posture better than braces alone' },
    ],
    causes: [
      { id: 'desk-slump', title: 'Prolonged Desk Slumping', desc: 'Low screens pulling head & shoulders forward', icon: 'tech' },
      { id: 'upper-crossed', title: 'Tight Chest & Weak Back', desc: 'Pectoral tightness rounding shoulders inward', icon: 'weakness' },
      { id: 'pelvic-tilt', title: 'Lower-Crossed Imbalance', desc: 'Tight hip flexors swaying the lower spine', icon: 'posture' },
      { id: 'one-side-carry', title: 'Uneven Bag & Phone Habits', desc: 'Heavy side totes & neck phone cradling', icon: 'strain' },
      { id: 'adolescent-growth', title: 'Adolescent Alignment', desc: 'Rapid growth spurts & slouching at study', icon: 'growth' },
      { id: 'sedentary', title: 'Lack of Postural Breaks', desc: 'Same seated spine angle for 6+ hours daily', icon: 'lifestyle' },
    ],
    whoCanGet: [
      { id: 'remote-workers', title: 'Software & Office Teams', desc: 'Multi-hour laptop ergonomics', icon: 'laptop' },
      { id: 'students', title: 'Students & Teens', desc: 'Studying hunched over desks', icon: 'students' },
      { id: 'drivers', title: 'Long-Distance Drivers', desc: 'Rounded lower back behind wheel', icon: 'commute' },
      { id: 'fitness-goers', title: 'Lifters & Runners', desc: 'Symmetry & overhead form correction', icon: 'fitness' },
      { id: 'everyone', title: 'Everyone', desc: 'Healthier daily standing & sitting', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'Rounded Shoulders & Forward Head', desc: 'Ears drifting noticeably ahead of shoulders in side mirrors or photos.', badge: 'Visual Sign' },
      { title: 'Burning Between Shoulder Blades', desc: 'End-of-day mid-back ache easing only when lying flat.', badge: 'Common' },
      { title: 'Lower-Back Arch Fatigue Standing', desc: 'Sore lower lumbar crease when standing in queues or kitchens.', badge: 'Pelvic Tilt' },
      { title: 'Shallow Breathing & Neck Tightness', desc: 'Collapsed rib cage restricting deep relaxed diaphragm breaths.', badge: 'Respiratory' },
    ],
    treatments: [
      { title: 'Full-Body Postural & Ergonomic Audit', desc: 'Measuring cervical, thoracic, and pelvic angles plus fixing desk setup.', badge: 'Assessment' },
      { title: 'Thoracic Extension & Chest Opening', desc: 'Foam-roller mobility and pec stretches restoring upright chest space.', badge: 'Mobility' },
      { title: 'Mid-Back & Deep Core Endurance', desc: 'Wall angels, rows, chin tucks, and glute bridges making good posture natural.', badge: 'Strength' },
      { title: 'Thoracic Manual Mobilization', desc: 'Relieving stiff mid-back joints so upright alignment feels effortless.', badge: 'Hands-on' },
    ],
    prevention: [
      { title: 'Remember: Your Best Posture Is Your Next Posture', desc: 'Shift positions and stand up briefly every 30–45 minutes.' },
      { title: 'Elevate Laptops With an External Keyboard', desc: 'Avoid hunching your shoulders down over low laptop keyboards.' },
      { title: 'Do 10 Wall Angels or Doorway Pec Stretches', desc: 'Two minutes daily reverses hours of forward-hunched desk work.' },
      { title: 'Balance Screen Time With Walking', desc: 'Brisk arm-swing walking naturally opens upper-back rotation.' },
    ],
  },

  'general-wellness': {
    id: 'general-wellness',
    title: 'General Wellness',
    tagline: 'Prevent Pain. Boost Mobility. Thrive Every Day.',
    image: 'assets/images/conditions/general-wellness.jpg',
    overviewDescription:
      'General wellness and preventive physiotherapy isn’t just for injury recovery—it helps active adults, busy professionals, and families evaluate hidden movement bottlenecks, improve joint mobility, build resilient functional strength, and stay pain-free year-round.',
    overviewQuote:
      'Preventive movement check-ups catch small stiffnesses today before they turn into painful injuries tomorrow.',
    quickFacts: [
      { icon: 'stat', text: 'Preventive mobility programs slash workplace and gym injury risk' },
      { icon: 'clock', text: 'Just 15–20 minutes of targeted daily mobility keeps joints youthful' },
      { icon: 'lightning', text: 'Improves energy, sleep quality, breathing, and athletic ease' },
      { icon: 'target', text: 'Personalized baseline assessments track strength and flexibility gains' },
    ],
    causes: [
      { id: 'desk-inactivity', title: 'Sedentary Stiffness', desc: 'Tight hips, shoulders & sluggish circulation', icon: 'lifestyle' },
      { id: 'fitness-plateau', title: 'Unbalanced Gym Routines', desc: 'Skipping mobility, core & stabilizer work', icon: 'weakness' },
      { id: 'stress-fatigue', title: 'Physical & Mental Stress', desc: 'Muscle guarding, shallow breath & fatigue', icon: 'strain' },
      { id: 'restarting-exercise', title: 'Returning to Fitness Safely', desc: 'Avoiding soreness spikes after long breaks', icon: 'repetition' },
      { id: 'preventive-check', title: 'Subtle Asymmetric Tightness', desc: 'Tight ankles or hips altering movement form', icon: 'posture' },
      { id: 'healthy-aging', title: 'Proactive Longevity', desc: 'Protecting joints & bone density early', icon: 'ageing' },
    ],
    whoCanGet: [
      { id: 'professionals', title: 'Busy Professionals', desc: 'Countering long desk workdays', icon: 'laptop' },
      { id: 'beginners', title: 'Fitness Beginners', desc: 'Starting workouts injury-free', icon: 'fitness' },
      { id: 'runners-yogis', title: 'Active Adults', desc: 'Optimizing flexibility & power', icon: 'running' },
      { id: 'seniors-active', title: 'Healthy Agers', desc: 'Sustaining vigor past 50+', icon: 'elderly' },
      { id: 'everyone', title: 'Everyone', desc: 'Lifelong movement health', icon: 'everyone' },
    ],
    symptoms: [
      { title: 'General Morning Stiffness or Tightness', desc: 'Feeling tight across calves, hamstrings, or shoulders when waking up.', badge: 'Mobility' },
      { title: 'Post-Workout Lingering Soreness', desc: 'Slow recovery or minor recurring aches whenever increasing exercise.', badge: 'Recovery' },
      { title: 'Low Core Stamina & Back Fatigue', desc: 'Back feeling tired halfway through shopping trips or household chores.', badge: 'Endurance' },
      { title: 'Desire for Safe Form Guidance', desc: 'Uncertain which stretches or strength drills fit your body safely.', badge: 'Preventive' },
    ],
    treatments: [
      { title: 'Full-Body Movement Screening', desc: 'Assessing ankle, hip, spine, and shoulder mobility plus symmetry baselines.', badge: 'Screening' },
      { title: 'Customized Mobility & Flexibility Flow', desc: 'Efficient 15-minute routines tailored to your stiffest daily movement areas.', badge: 'Mobility' },
      { title: 'Functional Core & Strength Blueprint', desc: 'Progressive bands, bodyweight, and breath control for resilient daily vigor.', badge: 'Strength' },
      { title: 'Recovery, Sleep & Ergonomic Coaching', desc: 'Practical lifestyle habits for energy, stress relief, and joint longevity.', badge: 'Holistic' },
    ],
    prevention: [
      { title: 'Combine Strength, Mobility & Cardio Weekly', desc: 'Balanced movement protects heart health, joints, and bone mineral strength.' },
      { title: 'Incorporate 5-Minute Morning Mobility', desc: 'Gentle cat-camel, hip openers, and shoulder circles wake up every joint.' },
      { title: 'Stay Hydrated & Active Between Meetings', desc: 'Consistent light walking fuels joint cartilage nutrition.' },
      { title: 'Schedule Seasonal Physio Check-Ins', desc: 'Refine your exercise form as your fitness goals evolve.' },
    ],
  },
};

const CONDITION_ID_ALIASES: Record<string, string> = {
  'lower-pain': 'back-pain',
  'lower-back-pain': 'back-pain',
  'back-pain-relief': 'back-pain',
  'neck-pain-management': 'neck-pain',
  'post-surgical': 'post-surgical-rehabilitation',
  'ankle-pain': 'foot-ankle-pain',
  'wrist-pain': 'hand-wrist-pain',
  'pediatric': 'pediatric-physiotherapy',
  'geriatric': 'geriatric-care',
  'geriatric-physiotherapy': 'geriatric-care',
  'neurological': 'neurological-conditions',
  'posture': 'posture-correction',
  'wellness': 'general-wellness',
  'pain-management': 'back-pain',
};

/** Resolves any route slug, query condition name, or alias to a known ConditionDetailData key. */
export function resolveConditionKey(raw?: string | null): string {
  if (!raw) return 'back-pain';
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/&/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (CONDITIONS_DETAIL_DATA[slug]) return slug;
  if (CONDITION_ID_ALIASES[slug]) return CONDITION_ID_ALIASES[slug];

  const matchByTitle = ALL_CONDITIONS.find(
    (c) => c.title.toLowerCase().replace(/[^a-z0-9]+/g, '') === raw.toLowerCase().replace(/[^a-z0-9]+/g, '')
  );
  if (matchByTitle && CONDITIONS_DETAIL_DATA[matchByTitle.id]) {
    return matchByTitle.id;
  }

  return 'back-pain';
}
