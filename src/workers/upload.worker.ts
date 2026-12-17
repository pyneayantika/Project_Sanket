/** Reads and validates uploads off the main thread (PRD M2, ROADMAP 3.6). */
import { expose } from "comlink";
import { createUploadApi } from "./upload-api";

expose(createUploadApi());
