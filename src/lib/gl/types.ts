export interface ScopePipeline {
  start(stream: MediaStream): Promise<void>;
  stop(): void;
  dispose(): void;
}
