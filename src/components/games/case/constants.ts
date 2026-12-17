export const CASE_WIDTH = 1.36;
export const CASE_HEIGHT = 1.9;
export const CASE_DEPTH = 0.14;
export const WALL_THICKNESS = 0.016;
export const CORNER_RADIUS = 0.02;
export const BEVEL_SIZE = 0.004;
export const SLEEVE_INSET = 0.022;

export const LID_OPEN_ANGLE = -2.44;
export const LID_FLAT_ANGLE = -2.98;
export const DISC_Z = -CASE_DEPTH / 2 + WALL_THICKNESS + 0.03;
export const PULL_DISTANCE = 0.5;

export const CAMERA_POSITION: [number, number, number] = [0, 0.75, 5.6];
export const CAMERA_DISTANCE = Math.hypot(...CAMERA_POSITION);
export const CAMERA_FOV = 28;
export const TAN_HALF_FOV = Math.tan((CAMERA_FOV * Math.PI) / 360);

export const TAU = Math.PI * 2;

export const DISC_RADIUS = 0.6;
export const DISC_LABEL_RADIUS = 0.598;
export const DISC_HUB_RADIUS = 0.17;
export const DISC_HOLE_RADIUS = 0.075;
export const DISC_THICKNESS = 0.012;
