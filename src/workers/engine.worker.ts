/** Runs the engine off the main thread (ARCHITECTURE §3, ROADMAP 2.9). */
import { expose } from "comlink";
import { engineApi } from "./engine-api";

expose(engineApi);
