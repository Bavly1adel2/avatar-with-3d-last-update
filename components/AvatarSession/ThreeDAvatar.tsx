import React, { useRef, useEffect, useState, Suspense } from 'react';
import { Canvas, useLoader, useFrame } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { OrbitControls, Environment, PresentationControls } from '@react-three/drei';
import * as THREE from 'three';
import { ANN_THERAPIST_QA } from '../../app/lib/ann-therapist-qa';
import { findBestAnswer } from '../../app/lib/mariem-knowledge-base';

/**
 * Enhanced 3D Avatar with Mariem Character System
 * Features:
 * - Mariem: 45-year-old patient with skin issues
 * - Much larger model size (10x scale) - centered on screen
 * - Lip-sync animation when talking
 * - Free camera controls (zoom in/out, pan, rotate)
 * - Character personality and conversation flow
 * - Integrated knowledge base for realistic responses
 */

interface ThreeDAvatarProps {
  isTalking: boolean;
  isConnected: boolean;
  className?: string;
}

// Mariem Character System
interface MariemCharacter {
  name: string;
  age: number;
  location: string;
  personality: {
    anxious: boolean;
    concerned: boolean;
    persistent: boolean;
    vulnerable: boolean;
  };
  symptoms: {
    skinCondition: string;
    duration: string;
    severity: string;
    triggers: string[];
    impact: string[];
  };
  familyHistory: string[];
  questions: string[];
  emotionalState: 'worried' | 'frustrated' | 'hopeful' | 'relieved' | 'neutral';
}

// Mariem Character Configuration
const MARIEM_CHARACTER: MariemCharacter = {
  name: "Mariem",
  age: 45,
  location: "United Arab Emirates",
  personality: {
    anxious: true,
    concerned: true,
    persistent: true,
    vulnerable: true,
  },
  symptoms: {
    skinCondition: "Dry, itchy, red, inflamed skin on arms and neck",
    duration: "A few months, getting progressively worse",
    severity: "Moderate to severe, affecting daily life",
    triggers: ["stress", "certain fabrics", "temperature changes"],
    impact: ["sleep disruption", "embarrassment", "daily activities affected", "itching at night"]
  },
  familyHistory: ["Mother has asthma", "Family history of allergies"],
  questions: [
    "What could be causing this?",
    "Is this something serious?",
    "How long will it take to get better?",
    "Are there things I should avoid?",
    "Will this come back?",
    "What can I do at home to help?"
  ],
  emotionalState: 'worried'
};

// 3D Model Component with Mariem Character and Lip-Sync
function AvatarModel({ 
  isTalking, 
  isConnected, 
  onContinuousTalkingChange,
  facialExpression 
}: { 
  isTalking: boolean; 
  isConnected: boolean;
  onContinuousTalkingChange: (talking: boolean) => void;
  facialExpression: 'neutral' | 'concerned' | 'thoughtful' | 'relieved';
}) {
  const modelRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const headRef = useRef<THREE.Mesh | null>(null);
  const jawBoneRef = useRef<THREE.Bone | null>(null);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [continuousTalking, setContinuousTalking] = useState(false);
  const talkingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastTalkingTimeRef = useRef<number>(0);
  
  // Enhanced lip-sync state for more realistic animation
  const [speechIntensity, setSpeechIntensity] = useState(0);

  // Load the GLTF model
  const gltf = useLoader(GLTFLoader, '/68a77506645c86eae5c0a6b1.glb');

  // Enhanced realistic continuous talking state management
  useEffect(() => {
    const now = Date.now();
    
    if (isTalking) {
      setContinuousTalking(true);
      onContinuousTalkingChange(true);
      lastTalkingTimeRef.current = now;
      
      // Clear any existing timeout
      if (talkingTimeoutRef.current) {
        clearTimeout(talkingTimeoutRef.current);
      }
      
      // Keep talking state active for realistic duration
      // Shorter duration for more natural transitions
      talkingTimeoutRef.current = setTimeout(() => {
        setContinuousTalking(false);
        onContinuousTalkingChange(false);
      }, 2500); // Reduced to 2.5 seconds for more natural speech patterns
      
    } else {
      // Only stop talking if we've been quiet for a realistic time
      if (talkingTimeoutRef.current) {
        clearTimeout(talkingTimeoutRef.current);
      }
      
      // Wait for natural pause in speech
      talkingTimeoutRef.current = setTimeout(() => {
        // Only stop if we haven't talked recently
        if (now - lastTalkingTimeRef.current > 2000) {
          setContinuousTalking(false);
          onContinuousTalkingChange(false);
        }
      }, 2000); // Reduced to 2 seconds for more responsive transitions
    }

    return () => {
      if (talkingTimeoutRef.current) {
        clearTimeout(talkingTimeoutRef.current);
      }
    };
  }, [isTalking, onContinuousTalkingChange]);

  useEffect(() => {
    if (gltf) {
      try {
        // Center and scale the model
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        
        // Center the model
        gltf.scene.position.sub(center);
        
        // Adjust Y position to show from mid-thigh to head
        gltf.scene.position.y += size.y * 0.2; // Move up slightly to frame the body properly
        
        // Scale to make avatar bigger and more prominent
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = 12 / maxDim; // Adjusted scale for full body view
        gltf.scene.scale.setScalar(scale);

        // Set up animation mixer
        if (gltf.animations && gltf.animations.length > 0) {
          mixerRef.current = new THREE.AnimationMixer(gltf.scene);
        }

        // Find the main head/face mesh for guaranteed lip-sync
        let headFound = false;
        
        gltf.scene.traverse((child) => {
          if (child instanceof THREE.Mesh && !headFound) {
            const name = child.name.toLowerCase();
            // Look for any mesh that could be the head/face
            if (name.includes('head') || name.includes('face') || name.includes('body') || 
                name.includes('character') || name.includes('avatar') || name.includes('model')) {
              headRef.current = child;
              headFound = true;
              console.log('Found main mesh for lip-sync:', child.name);
            }
          }
          
          // Also look for bones
          if (child instanceof THREE.Bone) {
            const name = child.name.toLowerCase();
            if (name.includes('jaw') || name.includes('mouth') || name.includes('head')) {
              jawBoneRef.current = child;
              console.log('Found jaw bone:', child.name);
            }
          }
        });
        
        // If no specific head found, use the first large mesh
        if (!headFound) {
          gltf.scene.traverse((child) => {
            if (child instanceof THREE.Mesh && !headFound) {
              // Use the first mesh we find as fallback
              headRef.current = child;
              headFound = true;
              console.log('Using fallback mesh for lip-sync:', child.name);
            }
          });
        }

        // Log all available meshes and bones for debugging
        console.log('Available meshes and bones:');
        gltf.scene.traverse((child) => {
          if (child instanceof THREE.Mesh || child instanceof THREE.Bone) {
            console.log(`${child instanceof THREE.Mesh ? 'Mesh' : 'Bone'}: ${child.name}`);
          }
        });

        if (!headFound) {
          console.warn('No suitable mesh found for lip-sync animation');
        }

      } catch (error) {
        console.error('Error setting up 3D model:', error);
      }
    }
  }, [gltf]);

  // Enhanced realistic lip-sync animation with natural speech patterns
  useFrame((state, delta) => {
    // Update animation mixer if it exists
    if (mixerRef.current) {
      mixerRef.current.update(delta);
    }

    // Use continuous talking state for smoother animation
    const shouldTalk = isTalking || continuousTalking;
    const time = state.clock.elapsedTime;
    
    if (shouldTalk) {
      // Create realistic speech patterns with multiple frequencies
      const primaryFrequency = 6; // Main speech rhythm
      const secondaryFrequency = 12; // Faster mouth movements for consonants
      const tertiaryFrequency = 3; // Slower breathing pattern
      
      // Combine multiple frequencies for natural speech
      const primaryMovement = Math.sin(time * primaryFrequency) * 0.3;
      const secondaryMovement = Math.sin(time * secondaryFrequency) * 0.15;
      const tertiaryMovement = Math.sin(time * tertiaryFrequency) * 0.05;
      
      // Add randomness for more natural variation
      const randomVariation = (Math.sin(time * 7) + Math.cos(time * 11)) * 0.02;
      
      // Combine all movements with natural weighting
      const mouthOpenAmount = primaryMovement + secondaryMovement + tertiaryMovement + randomVariation + 0.25;
      
      // Clamp to realistic range
      const clampedMouthAmount = Math.max(0, Math.min(1, mouthOpenAmount));
      
      // Create lip movement patterns (lips move more than jaw)
      const lipMovement = clampedMouthAmount * 0.8;
      const jawMovement = clampedMouthAmount * 0.4;
      
      // Update speech intensity for facial expression control
      setSpeechIntensity(clampedMouthAmount);
      
      // Method 1: Enhanced jaw bone animation with realistic constraints
      if (jawBoneRef.current) {
        // Realistic jaw movement - limited rotation for natural look
        jawBoneRef.current.rotation.x = jawMovement * 0.25; // Reduced for realism
        jawBoneRef.current.rotation.z = jawMovement * 0.02; // Very subtle side movement
        jawBoneRef.current.rotation.y = Math.sin(time * 4) * 0.01; // Subtle chewing motion
      }
      
      // Method 2: Enhanced morph target animation with realistic values
      if (headRef.current && headRef.current.morphTargetDictionary && headRef.current.morphTargetInfluences) {
        const morphDict = headRef.current.morphTargetDictionary;
        const morphInfluences = headRef.current.morphTargetInfluences;
        
        // Comprehensive list of mouth-related morph targets
        const mouthMorphs = [
          'mouthOpen', 'mouthWide', 'jawOpen', 'jawDrop', 'mouth', 'jaw',
          'mouthSmile', 'mouthFrown', 'mouthPucker', 'mouthShrugUpper',
          'mouthShrugLower', 'mouthPress', 'mouthDimple', 'mouthStretch'
        ];
        
                  mouthMorphs.forEach((morphName) => {
            if (morphDict[morphName] !== undefined) {
              const index = morphDict[morphName];
              // Apply different intensities based on morph target type
              if (morphName.includes('Open') || morphName.includes('Wide') || morphName.includes('Drop')) {
                morphInfluences[index] = clampedMouthAmount;
              } else if (morphName.includes('Smile') || morphName.includes('Stretch')) {
                // Dynamic smile based on speech intensity and facial expression
                const smileIntensity = facialExpression === 'relieved' ? 0.4 : 
                                     facialExpression === 'thoughtful' ? 0.1 : 
                                     clampedMouthAmount * 0.2;
                morphInfluences[index] = smileIntensity;
              } else if (morphName.includes('Frown') || morphName.includes('Press')) {
                // Concerned expression during speech
                const frownIntensity = facialExpression === 'concerned' ? 0.3 : 0;
                morphInfluences[index] = frownIntensity;
              } else {
                morphInfluences[index] = clampedMouthAmount * 0.5; // Moderate for other morphs
              }
            }
          });
      }
      
      // Method 3: Enhanced mesh scaling with realistic proportions
      if (headRef.current) {
        // More realistic scaling that maintains proportions
        const scaleY = 1 + lipMovement * 0.12; // Reduced for realism
        const scaleX = 1 + lipMovement * 0.06; // Horizontal scaling for lip movement
        const scaleZ = 1 + lipMovement * 0.03; // Depth scaling for mouth opening
        
        headRef.current.scale.set(scaleX, scaleY, scaleZ);
        
        // Add subtle rotation for more natural head movement during speech
        headRef.current.rotation.y = Math.sin(time * 2) * 0.02;
        headRef.current.rotation.z = Math.sin(time * 1.5) * 0.01;
      }
      
      // Method 4: Animate specific mouth/face meshes if available
      gltf.scene.traverse((child) => {
        if (child instanceof THREE.Mesh && child !== headRef.current) {
          const name = child.name.toLowerCase();
          
          // Target specific mouth/face areas
          if (name.includes('mouth') || name.includes('lip') || name.includes('face')) {
            const scaleY = 1 + lipMovement * 0.15;
            const scaleX = 1 + lipMovement * 0.08;
            child.scale.set(scaleX, scaleY, 1);
          }
          // Subtle animation for other face parts
          else if (name.includes('cheek') || name.includes('chin')) {
            const scaleY = 1 + lipMovement * 0.05;
            child.scale.setY(scaleY);
          }
          // Add subtle eye movement and blinking
          else if (name.includes('eye') || name.includes('eyelid')) {
            // Natural blinking pattern
            const blinkPattern = Math.sin(time * 0.8) > 0.95 ? 0.3 : 1;
            const eyeMovement = Math.sin(time * 0.5) * 0.02;
            
            child.scale.setY(blinkPattern);
            child.rotation.z = eyeMovement;
          }
        }
      });
      
      // Debug: log that we're actively animating
      if (process.env.NODE_ENV === 'development' && Math.random() < 0.005) {
        console.log('Enhanced lip-sync active:', { 
          isTalking, 
          continuousTalking, 
          shouldTalk, 
          mouthOpenAmount: clampedMouthAmount,
          lipMovement,
          jawMovement
        });
      }
      
    } else {
      // Realistic idle state with subtle breathing and micro-movements
      const breathingMovement = Math.sin(time * 1.2) * 0.015; // Natural breathing rate
      const microMovement = Math.sin(time * 3.5) * 0.005; // Subtle micro-expressions
      
      if (headRef.current) {
        // Very subtle breathing movement
        const scaleY = 1 + breathingMovement;
        const scaleX = 1 + breathingMovement * 0.3;
        
        headRef.current.scale.set(scaleX, scaleY, 1);
        
        // Subtle head movement
        headRef.current.rotation.y = Math.sin(time * 0.8) * 0.01;
        headRef.current.rotation.z = microMovement;
      }
      
      // Smooth reset for jaw bone
      if (jawBoneRef.current) {
        jawBoneRef.current.rotation.x *= 0.92; // Slower reset for realism
        jawBoneRef.current.rotation.z *= 0.92;
        jawBoneRef.current.rotation.y *= 0.95;
      }
      
      // Smooth reset for morph targets
      if (headRef.current && headRef.current.morphTargetInfluences) {
        headRef.current.morphTargetInfluences.forEach((_, index) => {
          if (headRef.current && headRef.current.morphTargetInfluences) {
            headRef.current.morphTargetInfluences[index] *= 0.92; // Slower reset
          }
        });
      }
      
      // Smooth reset for all other meshes with breathing animation
      gltf.scene.traverse((child) => {
        if (child instanceof THREE.Mesh && child !== headRef.current) {
          const name = child.name.toLowerCase();
          const currentScaleY = child.scale.y;
          
          if (name.includes('chest') || name.includes('body') || name.includes('torso')) {
            // Add subtle breathing movement to body parts
            const targetScale = 1 + breathingMovement * 0.03;
            child.scale.setY(currentScaleY * 0.92 + targetScale * 0.08);
          } else {
            const targetScale = 1 + breathingMovement * 0.02;
            child.scale.setY(currentScaleY * 0.92 + targetScale * 0.08);
          }
          
          // Add subtle eye blinking in idle state
          if (name.includes('eye') || name.includes('eyelid')) {
            const blinkPattern = Math.sin(time * 0.6) > 0.98 ? 0.2 : 1;
            child.scale.setY(blinkPattern);
          }
        }
      });
    }
  });

  if (!gltf) {
    return (
      <mesh>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="gray" />
      </mesh>
    );
  }

  return (
    <group ref={modelRef}>
      <primitive object={gltf.scene} />
    </group>
  );
}

// Main 3D Avatar Component
interface ThreeDAvatarProps {
  isTalking: boolean;
  isConnected: boolean;
  className?: string;
  onCameraReset?: () => void; // Add callback for camera reset
}

// Error Boundary Component
class ThreeDAvatarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('3D Avatar Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-gray-800 rounded-lg">
          <div className="text-center text-red-400">
            <div className="text-2xl mb-2">❌</div>
            <div className="text-sm">Failed to load 3D model</div>
            <div className="text-xs text-gray-500 mt-1">
              {this.state.error?.message || 'Unknown error'}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const ThreeDAvatar: React.FC<ThreeDAvatarProps> = ({ 
  isTalking, 
  isConnected, 
  className = "",
  onCameraReset
}) => {
  const orbitControlsRef = useRef<any>(null);
  const [testTalking, setTestTalking] = useState(false);
  const [continuousTalking, setContinuousTalking] = useState(false);
  const [forceContinuous, setForceContinuous] = useState(false);
  const [facialExpression, setFacialExpression] = useState<'neutral' | 'concerned' | 'thoughtful' | 'relieved'>('neutral');
  
  // Mariem Character Interface
  const [doctorInput, setDoctorInput] = useState('');
  const [mariemResponse, setMariemResponse] = useState('');
  const [showCharacterPanel, setShowCharacterPanel] = useState(false);
  
  // Mariem Character State
  const [mariemState, setMariemState] = useState<MariemCharacter>(MARIEM_CHARACTER);
  const [conversationPhase, setConversationPhase] = useState<'greeting' | 'waiting' | 'sharing' | 'questioning' | 'relieved'>('greeting');
  const [hasBeenAsked, setHasBeenAsked] = useState(false);
  
  // Enhanced animation state
  const [currentEmotion, setCurrentEmotion] = useState<any>({
    primary: 'neutral',
    intensity: 0.5,
    duration: 3000,
    timestamp: Date.now(),
    secondary: 'moderate',
    blend: 0.3
  });
  const [currentGesture, setCurrentGesture] = useState<any>({
    type: 'none',
    intensity: 0.5,
    duration: 2000,
    timestamp: Date.now(),
    naturalness: 0.8,
    microMovements: true
  });
  const [conversationText, setConversationText] = useState('');

  // Camera reset function
  const resetCamera = () => {
    if (orbitControlsRef.current) {
      orbitControlsRef.current.reset();
    }
    if (onCameraReset) {
      onCameraReset();
    }
  };

  // Update facial expression based on conversation context
  const updateFacialExpression = (input: string) => {
    const lowerInput = input.toLowerCase();
    
    if (lowerInput.includes('worried') || lowerInput.includes('concerned') || 
        lowerInput.includes('serious') || lowerInput.includes('worse')) {
      setFacialExpression('concerned');
    } else if (lowerInput.includes('hope') || lowerInput.includes('better') || 
               lowerInput.includes('relief') || lowerInput.includes('thank')) {
      setFacialExpression('relieved');
    } else if (lowerInput.includes('think') || lowerInput.includes('understand') || 
               lowerInput.includes('explain') || lowerInput.includes('question')) {
      setFacialExpression('thoughtful');
    } else {
      setFacialExpression('neutral');
    }
  };

  // Enhanced Mariem Character Interaction Methods - Real Patient Responses
  const mariemRespond = (input: string): string => {
    const lowerInput = input.toLowerCase();
    
    // Debug: Log the incoming message
    console.log('🔍 3D Avatar Processing message:', lowerInput);
    
    // Simple greetings - Mariem responds naturally as a patient
    if (lowerInput.includes('hi') || lowerInput.includes('hello') || lowerInput.includes('hey')) {
      setConversationPhase('greeting');
      return `Hi doctor.`;
    }
    
    // Use the knowledge base to find the best answer
    console.log('🔍 3D Avatar Looking up answer in knowledge base...');
    const response = findBestAnswer(input);
    console.log('✅ 3D Avatar Found answer:', response.substring(0, 50) + '...');
    
    return response;
    
    if (lowerInput.includes('tried so far to treat your symptoms') || lowerInput.includes('what have you tried') || 
        lowerInput.includes('tried so far') || lowerInput.includes('treatment attempts')) {
      return ANN_THERAPIST_QA.treatment_attempts.answer;
    }
    
    if (lowerInput.includes('affect your daily life') || lowerInput.includes('affect daily life') || 
        lowerInput.includes('daily life') || lowerInput.includes('impact on life')) {
      return ANN_THERAPIST_QA.impact_on_life.answer;
    }
    
    if (lowerInput.includes('affected you emotionally') || lowerInput.includes('emotional impact') || 
        lowerInput.includes('emotionally') || lowerInput.includes('emotional effect')) {
      return ANN_THERAPIST_QA.emotional_impact.answer;
    }
    
    if (lowerInput.includes('affect your sleep') || lowerInput.includes('sleep issues') || 
        lowerInput.includes('sleep') || lowerInput.includes('night')) {
      return ANN_THERAPIST_QA.sleep_issues.answer;
    }
    
    if (lowerInput.includes('affect your clothing choices') || lowerInput.includes('clothing choices') || 
        lowerInput.includes('clothing concerns') || lowerInput.includes('clothes')) {
      return ANN_THERAPIST_QA.clothing_concerns.answer;
    }
    
    if (lowerInput.includes('hoping to get from this visit') || lowerInput.includes('hoping from this visit') || 
        lowerInput.includes('hope for relief') || lowerInput.includes('what are you hoping')) {
      return ANN_THERAPIST_QA.hope_for_relief.answer;
    }
    
    if (lowerInput.includes('describe your skin symptoms') || lowerInput.includes('skin symptoms in detail') || 
        lowerInput.includes('symptoms in detail') || lowerInput.includes('describe symptoms')) {
      return ANN_THERAPIST_QA.symptom_description.answer;
    }
    
    // Treatment attempts - very specific
    if (lowerInput.includes('what have you tried') || lowerInput.includes('tried so far') || 
        lowerInput.includes('treatment attempts') || lowerInput.includes('what did you try')) {
      console.log('✅ 3D Avatar Matched: Treatment attempts');
      return ANN_THERAPIST_QA.treatment_attempts.answer;
    }

    // Impact on life - very specific
    if (lowerInput.includes('affect your daily life') || lowerInput.includes('affect daily life') || 
        lowerInput.includes('impact on life') || lowerInput.includes('how does this affect')) {
      console.log('✅ 3D Avatar Matched: Impact on life');
      return ANN_THERAPIST_QA.impact_on_life.answer;
    }

    // Sleep issues - very specific
    if (lowerInput.includes('affect your sleep') || lowerInput.includes('sleep issues') || 
        lowerInput.includes('sleep') || lowerInput.includes('night')) {
      console.log('✅ 3D Avatar Matched: Sleep issues');
      return ANN_THERAPIST_QA.sleep_issues.answer;
    }

    // Clothing concerns - very specific
    if (lowerInput.includes('clothing choices') || lowerInput.includes('clothing concerns') || 
        lowerInput.includes('clothes') || lowerInput.includes('what you wear')) {
      console.log('✅ 3D Avatar Matched: Clothing concerns');
      return ANN_THERAPIST_QA.clothing_concerns.answer;
    }

    // Hope for relief - very specific
    if (lowerInput.includes('hoping from this visit') || lowerInput.includes('hope for relief') || 
        lowerInput.includes('what are you hoping') || lowerInput.includes('what do you hope')) {
      console.log('✅ 3D Avatar Matched: Hope for relief');
      return ANN_THERAPIST_QA.hope_for_relief.answer;
    }

    // NOW check the general problem question LAST
    if ((lowerInput.includes('what') && lowerInput.includes('problem')) || 
        (lowerInput.includes('what') && lowerInput.includes('issue')) || 
        (lowerInput.includes('what') && lowerInput.includes('wrong')) || 
        (lowerInput.includes('what') && lowerInput.includes('bother')) ||
        lowerInput.includes('what brings you') ||
        lowerInput.includes('what is your problem')) {
      console.log('✅ 3D Avatar Matched: Main problem question');
      setHasBeenAsked(true);
      setConversationPhase('sharing');
      setMariemState(prev => ({ ...prev, emotionalState: 'worried' }));
      
      return ANN_THERAPIST_QA.initial_greeting.answer;
    }
    
    if (lowerInput.includes('tell') && (lowerInput.includes('more') || lowerInput.includes('about'))) {
      setHasBeenAsked(true);
      setConversationPhase('sharing');
      setMariemState(prev => ({ ...prev, emotionalState: 'worried' }));
      
      return `Well, it started about a few months ago with just a little dry skin, but now it's much worse. My skin is very dry and itchy, and it gets red and inflamed. The worst part is the itching at night - it keeps me awake and I can't sleep properly. I also feel embarrassed to wear short sleeves because of how it looks. It's really affecting my daily life and work.`;
    }
    
    if (lowerInput.includes('what') && lowerInput.includes('happen')) {
      setHasBeenAsked(true);
      setConversationPhase('sharing');
      setMariemState(prev => ({ ...prev, emotionalState: 'worried' }));
      
      return `It started gradually - just some dry patches on my arms. But over the past few months, it's gotten much worse. Now I have red, inflamed areas that itch constantly, especially at night. I've tried different moisturizers and creams, but nothing seems to help much. The itching is so bad sometimes that I can't concentrate on my work.`;
    }
    
    // Symptom questions
    if (lowerInput.includes('symptom') || lowerInput.includes('feel') || lowerInput.includes('experience') || lowerInput.includes('look')) {
      return `My skin is very dry and itchy, and it gets red and inflamed. The worst part is the itching at night - it keeps me awake. I also feel embarrassed to wear short sleeves because of how it looks. It's really affecting my daily life. The affected areas are mostly on my arms and neck.`;
    }
    
    if (lowerInput.includes('itch') || lowerInput.includes('pain') || lowerInput.includes('hurt')) {
      return `Yes, the itching is really bad, especially at night. It's not exactly painful, but the constant itching is very uncomfortable and it keeps me awake. Sometimes I scratch without realizing it, and that makes it worse.`;
    }
    
    if (lowerInput.includes('red') || lowerInput.includes('color') || lowerInput.includes('appearance')) {
      return `Yes, the affected areas are red and inflamed. They look dry and scaly, and sometimes they crack. It's very noticeable, which is why I feel embarrassed to wear short sleeves or show my arms.`;
    }
    
    // Duration and timeline questions
    if (lowerInput.includes('how long') || lowerInput.includes('when') || lowerInput.includes('start') || lowerInput.includes('begin')) {
      return `It started about a few months ago, and it's been getting progressively worse. At first it was just a little dry skin, but now it's really bad. I thought it would go away on its own, but it's just getting worse.`;
    }
    
    if (lowerInput.includes('worse') || lowerInput.includes('better') || lowerInput.includes('improve')) {
      return `It's definitely getting worse, not better. When it first started, it was just small dry patches. But now the areas are larger, more red, and the itching is much more intense. I'm really worried it will keep getting worse.`;
    }
    
    // Family history questions
    if (lowerInput.includes('family') || lowerInput.includes('mother') || lowerInput.includes('asthma') || lowerInput.includes('history')) {
      return `Yes, my mother has asthma, and there's a family history of allergies. Could that be related to my skin problem? I've never had skin issues before, but I do have some seasonal allergies.`;
    }
    
    if (lowerInput.includes('allergy') || lowerInput.includes('allergic')) {
      return `I do have some seasonal allergies, especially to pollen. But I've never had skin allergies before. Do you think this could be an allergic reaction to something?`;
    }
    
    // Trigger and cause questions
    if (lowerInput.includes('trigger') || lowerInput.includes('worse') || lowerInput.includes('avoid') || lowerInput.includes('cause')) {
      return `I notice it gets worse when I'm stressed, and sometimes certain fabrics make it itch more. Temperature changes seem to affect it too. I've tried to avoid wool and synthetic fabrics, but it doesn't seem to make much difference.`;
    }
    
    if (lowerInput.includes('stress') || lowerInput.includes('anxiety')) {
      return `Yes, I think stress makes it worse. I've been under a lot of stress at work lately, and I notice the itching gets more intense during stressful periods. But I'm not sure if that's the cause or just makes it worse.`;
    }
    
    // Impact on daily life questions
    if (lowerInput.includes('affect') || lowerInput.includes('sleep') || lowerInput.includes('daily') || lowerInput.includes('work')) {
      return `It's really affecting my sleep because the itching gets so bad at night. I'm also embarrassed about how it looks, so I avoid wearing certain clothes. It's frustrating because it's interfering with my daily activities and work. I can't concentrate properly when I'm constantly itching.`;
    }
    
    if (lowerInput.includes('sleep') || lowerInput.includes('night')) {
      return `The itching is worst at night, which makes it very hard to sleep. I wake up several times during the night because of the itching. I'm exhausted during the day, which affects my work and daily activities.`;
    }
    
    if (lowerInput.includes('clothes') || lowerInput.includes('wear') || lowerInput.includes('embarrass')) {
      return `Yes, I'm embarrassed about how it looks, so I avoid wearing short sleeves or anything that shows my arms. I have to be careful about what fabrics I wear because some make the itching worse. It's affecting my confidence and how I dress.`;
    }
    
    // Treatment and medication questions
    if (lowerInput.includes('treatment') || lowerInput.includes('medicine') || lowerInput.includes('cream') || lowerInput.includes('ointment')) {
      return `I've tried different moisturizers and over-the-counter creams, but nothing seems to help much. I'm worried about using strong medications, but I'm also desperate for relief. What do you think would work best for me?`;
    }
    
    if (lowerInput.includes('steroid') || lowerInput.includes('corticosteroid')) {
      return `I've heard about corticosteroids, but I'm concerned about using them too much. Are they safe for long-term use? I'm worried about side effects, but I'm also desperate for some relief from this itching.`;
    }
    
    // Follow-up and prognosis questions
    if (lowerInput.includes('better') || lowerInput.includes('improve') || lowerInput.includes('cure')) {
      return `I really hope this can get better. How long do you think it will take to see improvement? I'm willing to try whatever you recommend. I just want to be able to sleep properly and not feel embarrassed about my skin.`;
    }
    
    if (lowerInput.includes('chronic') || lowerInput.includes('permanent') || lowerInput.includes('forever')) {
      return `Oh no, you don't think this is permanent, do you? I really hope this isn't something I'll have to deal with forever. Is there anything I can do to prevent it from getting worse?`;
    }
    
    // General medical questions
    if (lowerInput.includes('diagnosis') || lowerInput.includes('what is it') || lowerInput.includes('condition')) {
      return `I'm really curious about what this could be. Is it eczema? Or something else? I want to understand what's happening to my skin so I can take better care of it.`;
    }
    
    // Default response for unrecognized questions
    return `I'm not sure I understand that question, doctor. Could you explain it differently? I want to make sure I give you the right information to help me.`;
    
    // Treatment and help questions
    if (lowerInput.includes('try') || lowerInput.includes('cream') || lowerInput.includes('medicine') || lowerInput.includes('treatment')) {
      return `I've tried several moisturizers and over-the-counter creams, but nothing seems to help much. I've also tried some natural remedies like aloe vera and coconut oil, but they don't seem to make a difference. I'm really hoping you can help me find something that works.`;
    }
    
    if (lowerInput.includes('help') || lowerInput.includes('cure') || lowerInput.includes('fix')) {
      return `I really hope you can help me, doctor. This is really affecting my quality of life. I'm willing to try anything that might help. Do you think this is something that can be cured, or will I have to live with it?`;
    }
    
    // Diagnosis and explanation questions
    if (lowerInput.includes('diagnosis') || lowerInput.includes('condition') || lowerInput.includes('treatment') || lowerInput.includes('what is it')) {
      setConversationPhase('questioning');
      setMariemState(prev => ({ ...prev, emotionalState: 'hopeful' }));
      
      return `Oh, that makes me feel better to understand what's happening. But I have some questions - is this something serious? How long will it take to get better? And what can I do at home to help?`;
    }
    
    // Advice and recommendations questions
    if (lowerInput.includes('advice') || lowerInput.includes('recommend') || lowerInput.includes('suggest') || lowerInput.includes('should')) {
      setConversationPhase('relieved');
      setMariemState(prev => ({ ...prev, emotionalState: 'relieved' }));
      
      return `Thank you for explaining that, doctor. I feel much better now. I'll follow your advice and I hope this helps. Will this condition come back, or can we prevent it from happening again?`;
    }
    
    // Questions about the future
    if (lowerInput.includes('future') || lowerInput.includes('long term') || lowerInput.includes('permanent')) {
      return `I'm really worried about whether this is permanent or if it will keep getting worse. I hope it's something that can be treated and won't affect me for the rest of my life.`;
    }
    
    if (lowerInput.includes('prevent') || lowerInput.includes('avoid') || lowerInput.includes('stop')) {
      return `I want to know what I can do to prevent this from getting worse or coming back. I'm willing to make any lifestyle changes if it will help.`;
    }
    
    // General conversation and greetings (CHECK THESE LAST)
    if (lowerInput.includes('hi') || lowerInput.includes('hello') || lowerInput.includes('greet') || lowerInput.includes('good')) {
      if (!hasBeenAsked) {
        return `Hello doctor. I'm Mariem. I'm here because I'm having some skin problems that are really worrying me.`;
      } else {
        return `Hello doctor. Thank you for seeing me today.`;
      }
    }
    
    if (lowerInput.includes('how') && lowerInput.includes('you')) {
      return `I'm okay, but I'm really worried about my skin condition. It's been affecting my sleep and daily life. I'm hoping you can help me figure out what's going on.`;
    }
    
    if (lowerInput.includes('thank') || lowerInput.includes('thanks')) {
      return `You're welcome, doctor. I really appreciate you taking the time to help me with this.`;
    }
    
    // If not sure what to say, ask for clarification
    if (!hasBeenAsked) {
      return `I'm not sure I understand your question, doctor. Could you explain what you'd like to know about my skin problem? I'm here to get help and I want to make sure I understand everything.`;
    }
    
    // Default response for other questions
    return `I'm not sure I understand. Could you explain that in simpler terms? I'm really concerned about my skin and want to make sure I understand everything. I'm here to get help and I want to be completely honest about my symptoms.`;
  };

  // Character State Display
  const getCharacterStatus = (): string => {
    switch (mariemState.emotionalState) {
      case 'worried': return '😟 Worried';
      case 'frustrated': return '😤 Frustrated';
      case 'hopeful': return '😌 Hopeful';
      case 'relieved': return '😊 Relieved';
      default: return '😐 Neutral';
    }
  };

  const getConversationPhase = (): string => {
    switch (conversationPhase) {
      case 'greeting': return '👋 Greeting';
      case 'waiting': return '⏳ Waiting';
      case 'sharing': return '💬 Sharing Symptoms';
      case 'questioning': return '❓ Asking Questions';
      case 'relieved': return '😌 Feeling Better';
      default: return '💭 Thinking';
    }
  };

  // Enhanced doctor input handler with realistic patient responses
  const handleDoctorInput = () => {
    if (!doctorInput.trim()) return;
    
    // Update facial expression based on input
    updateFacialExpression(doctorInput);
    
    const response = mariemRespond(doctorInput);
    setMariemResponse(response);
    setDoctorInput('');
    
    // Trigger talking animation with realistic timing
    setTestTalking(true);
    const talkingDuration = Math.max(response.length * 80, 2000); // Minimum 2 seconds
    setTimeout(() => setTestTalking(false), talkingDuration);
    
    // Update emotional state based on response content
    if (response.includes('worried') || response.includes('frustrated') || response.includes('embarrassed')) {
      setMariemState(prev => ({ ...prev, emotionalState: 'worried' }));
    } else if (response.includes('hope') || response.includes('better') || response.includes('relief')) {
      setMariemState(prev => ({ ...prev, emotionalState: 'hopeful' }));
    }
  };

  return (
    <div className={`w-full h-full bg-gradient-to-br from-gray-900 to-black rounded-lg overflow-hidden ${className}`}>
      <ThreeDAvatarErrorBoundary>
        <Canvas
          camera={{ position: [0, 1, 8], fov: 50 }} // Positioned to show full body from mid-thigh to head
          style={{ background: 'transparent' }}
        >
        {/* Lighting */}
        <ambientLight intensity={0.6} />
        <directionalLight 
          position={[10, 10, 5]} 
          intensity={1} 
          castShadow 
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
        />
        <pointLight position={[-10, -10, -10]} intensity={0.5} />
        
        {/* Environment for better reflections */}
        <Environment preset="city" />
        
        {/* 3D Model - Centered */}
        <Suspense fallback={
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial color="#4a90e2" />
            <meshStandardMaterial attach="material" color="#4a90e2" transparent opacity={0.5} />
          </mesh>
        }>
          <group position={[0, 0, 0]}>
            <AvatarModel 
              isTalking={isTalking || testTalking || forceContinuous} 
              isConnected={isConnected} 
              onContinuousTalkingChange={setContinuousTalking}
              facialExpression={facialExpression}
            />
          </group>
        </Suspense>
        
        {/* Controls - Optimized for full body view */}
        <PresentationControls
          global
          rotation={[0, 0, 0]}
          polar={[-Math.PI / 4, Math.PI / 4]} // Limited vertical range for better framing
          azimuth={[-Math.PI / 3, Math.PI / 3]} // Limited horizontal range for centered view
          snap
          speed={0.5}
        >
          <OrbitControls 
            ref={orbitControlsRef}
            enableZoom={true}
            enablePan={true}
            enableRotate={true}
            minDistance={0.1} // Allow very close zoom
            maxDistance={100} // Allow very far zoom
            autoRotate={false}
            autoRotateSpeed={0.5}
            target={[0, 0.5, 0]} // Target slightly above center for better framing
          />
        </PresentationControls>
              </Canvas>
      </ThreeDAvatarErrorBoundary>
      
      {/* Mariem Character Panel Toggle */}
      <button
        onClick={() => setShowCharacterPanel(!showCharacterPanel)}
        className={`absolute top-4 right-4 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
          showCharacterPanel 
            ? 'bg-purple-600 hover:bg-purple-700 text-white' 
            : 'bg-blue-600 hover:bg-blue-700 text-white'
        }`}
      >
        {showCharacterPanel ? 'Hide' : 'Show'} Mariem
      </button>

      {/* Mariem Character Panel */}
      {showCharacterPanel && (
        <div className="absolute top-16 right-4 bg-black/90 text-white p-4 rounded-lg max-w-sm text-sm">
          <div className="mb-3">
            <h3 className="font-bold text-lg mb-2">👩‍⚕️ Mariem - Patient</h3>
            <div className="space-y-1 text-xs">
              <div><strong>Age:</strong> 45 years old</div>
              <div><strong>Location:</strong> UAE</div>
              <div><strong>Main Issue:</strong> Skin problems</div>
            </div>
          </div>
          
          <div className="mb-3">
            <div className="text-xs text-gray-300 mb-1">Emotional State:</div>
            <div className="bg-purple-600/30 px-2 py-1 rounded text-center">
              {getCharacterStatus()}
            </div>
          </div>
          
          <div className="mb-3">
            <div className="text-xs text-gray-300 mb-1">Conversation Phase:</div>
            <div className="bg-blue-600/30 px-2 py-1 rounded text-center">
              {getConversationPhase()}
            </div>
          </div>
          
          <div className="mb-3">
            <div className="text-xs text-gray-300 mb-1">Key Symptoms:</div>
            <div className="text-xs space-y-1">
              <div>• Dry, itchy, red skin on arms & neck</div>
              <div>• Worse at night, affects sleep</div>
              <div>• Getting progressively worse</div>
              <div>• Family history of allergies</div>
            </div>
          </div>
          
          <div className="mb-3">
            <div className="text-xs text-gray-300 mb-1">Personality Traits:</div>
            <div className="text-xs space-y-1">
              <div>• 😰 Anxious & concerned</div>
              <div>• 💬 Asks many questions</div>
              <div>• 😤 Persistent about answers</div>
              <div>• 😔 Vulnerable & worried</div>
            </div>
          </div>
          
          {/* Doctor Input Interface */}
          <div className="mb-3">
            <div className="text-xs text-gray-300 mb-2">💬 Test Doctor Input:</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={doctorInput}
                onChange={(e) => setDoctorInput(e.target.value)}
                placeholder="Type as doctor..."
                className="flex-1 px-2 py-1 text-xs bg-gray-800 rounded border border-gray-600 text-white placeholder-gray-400"
                onKeyPress={(e) => e.key === 'Enter' && handleDoctorInput()}
              />
              <button
                onClick={handleDoctorInput}
                className="px-3 py-1 text-xs bg-blue-600 hover:bg-blue-700 rounded text-white"
              >
                Send
              </button>
            </div>
            
            {/* Example Questions */}
            <div className="mt-2">
              <div className="text-xs text-gray-400 mb-1">💡 Try these questions:</div>
              <div className="space-y-1">
                <button
                  onClick={() => {
                    setDoctorInput("What is your name?");
                    handleDoctorInput();
                  }}
                  className="block w-full text-left text-xs text-blue-300 hover:text-blue-200 px-2 py-1 rounded hover:bg-blue-600/20"
                >
                  • What is your name?
                </button>
                <button
                  onClick={() => {
                    setDoctorInput("Tell me more about your issue");
                    handleDoctorInput();
                  }}
                  className="block w-full text-left text-xs text-blue-300 hover:text-blue-200 px-2 py-1 rounded hover:bg-blue-600/20"
                >
                  • Tell me more about your issue
                </button>
                <button
                  onClick={() => {
                    setDoctorInput("What happened?");
                    handleDoctorInput();
                  }}
                  className="block w-full text-left text-xs text-blue-300 hover:text-blue-200 px-2 py-1 rounded hover:bg-blue-600/20"
                >
                  • What happened?
                </button>
                <button
                  onClick={() => {
                    setDoctorInput("How long have you had this problem?");
                    handleDoctorInput();
                  }}
                  className="block w-full text-left text-xs text-blue-300 hover:text-blue-200 px-2 py-1 rounded hover:bg-blue-600/20"
                >
                  • How long have you had this problem?
                </button>
                <button
                  onClick={() => {
                    setDoctorInput("How does it affect your daily life?");
                    handleDoctorInput();
                  }}
                  className="block w-full text-left text-xs text-blue-300 hover:text-blue-200 px-2 py-1 rounded hover:bg-blue-600/20"
                >
                  • How does it affect your daily life?
                </button>
                
                {/* New Knowledge Base Questions */}
                <div className="mt-2 pt-2 border-t border-gray-600">
                  <div className="text-xs text-gray-400 mb-1">🧠 Knowledge Base Questions:</div>
                  <button
                    onClick={() => {
                      setDoctorInput("Describe your symptoms in detail");
                      handleDoctorInput();
                    }}
                    className="block w-full text-left text-xs text-green-300 hover:text-green-200 px-2 py-1 rounded hover:bg-green-600/20"
                  >
                    • Describe your symptoms in detail
                  </button>
                  <button
                    onClick={() => {
                      setDoctorInput("Do you have family history of asthma or allergies?");
                      handleDoctorInput();
                    }}
                    className="block w-full text-left text-xs text-green-300 hover:text-green-200 px-2 py-1 rounded hover:bg-green-600/20"
                  >
                    • Family history of asthma/allergies?
                  </button>
                  <button
                    onClick={() => {
                      setDoctorInput("What are your concerns about treatment options?");
                      handleDoctorInput();
                    }}
                    className="block w-full text-left text-xs text-green-300 hover:text-green-200 px-2 py-1 rounded hover:bg-green-600/20"
                  >
                    • Concerns about treatment options?
                  </button>
                  <button
                    onClick={() => {
                      setDoctorInput("How does this affect your sleep?");
                      handleDoctorInput();
                    }}
                    className="block w-full text-left text-xs text-green-300 hover:text-green-200 px-2 py-1 rounded hover:bg-green-600/20"
                  >
                    • How does this affect your sleep?
                  </button>
                  <button
                    onClick={() => {
                      setDoctorInput("What are you hoping to get from this visit?");
                      handleDoctorInput();
                    }}
                    className="block w-full text-left text-xs text-green-300 hover:text-green-200 px-2 py-1 rounded hover:bg-green-600/20"
                  >
                    • What do you hope to get from this visit?
                  </button>
                </div>
              </div>
            </div>
          </div>
          
          {/* Mariem's Response */}
          {mariemResponse && (
            <div className="mb-3">
              <div className="text-xs text-gray-300 mb-1">👩‍⚕️ Mariem's Response:</div>
              <div className="bg-purple-600/30 px-3 py-2 rounded text-xs">
                "{mariemResponse}"
              </div>
            </div>
          )}
        </div>
      )}
      
             {/* Test Lip-Sync Button */}
       <button
         onClick={() => setTestTalking(!testTalking)}
         className={`absolute top-20 left-4 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
           testTalking 
             ? 'bg-red-600 hover:bg-red-700 text-white' 
             : 'bg-green-600 hover:bg-green-700 text-white'
         }`}
       >
         {testTalking ? 'Stop' : 'Test'} Lip-Sync
       </button>

       {/* Force Continuous Mode Button */}
       <button
         onClick={() => setForceContinuous(!forceContinuous)}
         className={`absolute top-32 left-4 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
           forceContinuous 
             ? 'bg-purple-600 hover:bg-purple-700 text-white' 
             : 'bg-gray-600 hover:bg-gray-700 text-white'
         }`}
       >
         {forceContinuous ? 'Disable' : 'Enable'} Continuous
       </button>
      
      {/* Status Indicator */}
      <div className="absolute top-4 left-4 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-medium">
        {isConnected ? (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
            3D Avatar Active
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-gray-400 rounded-full"></span>
            3D Avatar Ready
          </span>
        )}
      </div>
      
             {/* Talking Indicator with Lip-Sync Status */}
      {(isTalking || testTalking) && (
        <div className="absolute top-4 right-4 bg-blue-600/80 text-white px-3 py-1 rounded-full text-xs font-medium animate-pulse">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-white rounded-full animate-bounce"></span>
            Lip-Sync Active
          </span>
        </div>
      )}

      {/* Continuous Talking Indicator */}
      {continuousTalking && !isTalking && (
        <div className="absolute top-16 right-4 bg-purple-600/80 text-white px-3 py-1 rounded-full text-xs font-medium">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
            Continuous Mode
          </span>
        </div>
      )}

      {/* Force Continuous Mode Indicator */}
      {forceContinuous && (
        <div className="absolute top-28 right-4 bg-purple-800/90 text-white px-3 py-1 rounded-full text-xs font-medium">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse"></span>
            Force Continuous
          </span>
        </div>
      )}

      {/* Debug Info - Only show in development */}
      {process.env.NODE_ENV === 'development' && (
        <div className="absolute bottom-4 right-4 bg-gray-800/80 text-white px-3 py-1 rounded-full text-xs font-medium">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 bg-yellow-400 rounded-full"></span>
            Debug Mode
          </span>
        </div>
      )}

      {/* Audio Status */}
      <div className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-1 rounded-full text-xs font-medium">
        <span className="flex items-center gap-2">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
          Audio Active
        </span>
      </div>
    </div>
  );
};
