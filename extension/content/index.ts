import { isToolbarCaptureClicked } from "../lib/messages";
import { captureVisiblePost, initPostCapture } from "./post";
import { captureCurrentProfile, initProfileCapture, isProfileRoute } from "./profile";

initProfileCapture();
initPostCapture();

chrome.runtime.onMessage.addListener((message: unknown) => {
  if (isToolbarCaptureClicked(message)) {
    if (isProfileRoute()) {
      captureCurrentProfile();
    } else {
      captureVisiblePost();
    }
  }
  return false;
});
