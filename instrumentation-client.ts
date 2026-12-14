import { installErrorCapture } from "@/lib/diagnostics/error-log";
import { startInstallCapture } from "@/lib/pwa/install";

startInstallCapture();
installErrorCapture();
