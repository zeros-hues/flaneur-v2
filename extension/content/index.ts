import { isToolbarCaptureClicked } from "../lib/messages";
import { initAmbientEnrichment } from "./ambient";
import { captureVisiblePost, initPostCapture } from "./post";
import { captureCurrentProfile, initProfileCapture, isProfileRoute } from "./profile";
import { isSavedPostsRoute, openSavedPostsCollector } from "./saved-posts";

initProfileCapture();
initPostCapture();
initAmbientEnrichment();

chrome.runtime.onMessage.addListener((message: unknown) => {
  if (isToolbarCaptureClicked(message)) {
    if (isSavedPostsRoute(window.location.href)) {
      openSavedPostsCollector();
    } else if (isProfileRoute()) {
      captureCurrentProfile();
    } else {
      captureVisiblePost();
    }
  }
  return false;
});
