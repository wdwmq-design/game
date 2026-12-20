import { z } from 'zod';

export const ObjectTypeSchema = z.enum([
  'sofa',
  'table',
  'chair',
  'bed',
  'desk',
  'cabinet',
  'plant',
  'rug',
  'box',
  'tree',
  'bush',
  'bench',
  'cone',
  'car',
  'barrier',
  'ramp',
]);

export type ObjectType = z.infer<typeof ObjectTypeSchema>;

export const Vec2Schema = z.object({
  x: z.number().catch(0),
  z: z.number().catch(0),
});

export type Vec2 = z.infer<typeof Vec2Schema>;

export const SceneObjectSchema = z
  .object({
    id: z.string().catch('obj-1'),
    label: z.string().catch('Obstacle'),
    type: ObjectTypeSchema.catch('box'),
    position: Vec2Schema.catch({ x: 0, z: 0 }),
    width: z.number().min(0.2).max(12).catch(1),
    depth: z.number().min(0.2).max(12).catch(1),
    height: z.number().min(0.02).max(8).catch(0.8),
    rotation_y: z.number().catch(0),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).catch('#4B5563'),
    obstacle: z.boolean().optional(),
  })
  .transform((obj) => ({
    ...obj,
    obstacle:
      obj.type === 'rug' || obj.type === 'ramp'
        ? false
        : (obj.obstacle ?? true),
  }));

export type SceneObject = z.infer<typeof SceneObjectSchema>;

export const EnvironmentSchema = z.object({
  type: z.enum(['indoor_room', 'outdoor_area']).catch('indoor_room'),
  room_name: z.string().catch('Scanned Arena'),
  width: z.number().min(4).max(24).catch(10),
  depth: z.number().min(4).max(24).catch(8),
  wall_height: z.number().min(0.5).max(6).catch(2.8),
  floor_type: z
    .enum(['wood', 'tile', 'carpet', 'concrete', 'grass', 'asphalt', 'dirt'])
    .catch('wood'),
  floor_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).catch('#2B2D36'),
  wall_color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).catch('#1B1F29'),
  lighting_mood: z.enum(['warm', 'cool', 'dim', 'outdoor']).catch('cool'),
});

export type EnvironmentData = z.infer<typeof EnvironmentSchema>;

export const SpawnPoseSchema = z.object({
  x: z.number().catch(0),
  z: z.number().catch(0),
  rotation_y: z.number().catch(0),
});

export type SpawnPose = z.infer<typeof SpawnPoseSchema>;

export const SceneDataSchema = z.object({
  environment: EnvironmentSchema.catch({
    type: 'indoor_room',
    room_name: 'Scanned Arena',
    width: 10,
    depth: 8,
    wall_height: 2.8,
    floor_type: 'wood',
    floor_color: '#2B2D36',
    wall_color: '#1B1F29',
    lighting_mood: 'cool',
  }),
  objects: z.array(SceneObjectSchema).catch([]),
  recommended_start: SpawnPoseSchema.catch({ x: 0, z: 0, rotation_y: 0 }),
  default_checkpoints: z.array(Vec2Schema).catch([]),
});

export type SceneData = z.infer<typeof SceneDataSchema>;

export const BonusObstacleSchema = z.object({
  x: z.number().catch(0),
  z: z.number().catch(0),
  radius: z.number().min(0.15).max(2).catch(0.35),
});

export type BonusObstacle = z.infer<typeof BonusObstacleSchema>;

export const ChallengeDataSchema = z.object({
  mission_name: z.string().catch('Time Trial Circuit'),
  difficulty: z.enum(['easy', 'medium', 'hard']).catch('medium'),
  time_limit: z.number().min(15).max(300).catch(60),
  checkpoints: z.array(Vec2Schema).catch([]),
  bonus_obstacles: z.array(BonusObstacleSchema).optional().catch(undefined),
  instructions: z
    .string()
    .catch('Hit all checkpoints cleanly before the timer expires.'),
});

export type ChallengeData = z.infer<typeof ChallengeDataSchema>;

export type GamePhase =
  | 'UPLOAD'
  | 'SCANNING'
  | 'BUILDER'
  | 'RACING'
  | 'RESULTS';

export type CameraMode = 'chase' | 'hood' | 'topdown';
