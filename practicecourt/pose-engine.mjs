import {FilesetResolver,PoseLandmarker} from './vision/vision_bundle.mjs';
export async function loadPose(){
 const root=new URL('./vision/',import.meta.url).href;
 const files=await FilesetResolver.forVisionTasks(root.slice(0,-1));
 return PoseLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:root+'pose.task',delegate:'CPU'},
  runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6,outputSegmentationMasks:false
 });
}
