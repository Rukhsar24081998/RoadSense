/**
 * Continuous live-GPS camera follow is only appropriate when the device
 * is on (or near) the selected route. Far-away GPS must not hijack the camera
 * to look like the planned route starts at the live position.
 */
export function shouldFollowLiveGps(followCamera: boolean, isOffRoute: boolean): boolean {
  return followCamera && !isOffRoute;
}

export type RecenterCameraAction = "follow_live_gps" | "fit_selected_route";

/**
 * Recenter policy:
 * - On route → center/follow the live GPS puck.
 * - Off route → refit the selected/planned route (never fly to distant GPS).
 */
export function recenterCameraAction(isOffRoute: boolean): RecenterCameraAction {
  return isOffRoute ? "fit_selected_route" : "follow_live_gps";
}
