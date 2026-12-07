import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import pkg from '../package.json' with { type: 'json' };
import { ANALYSIS_MAX_WIDTH } from '../../src/lib/scopes/image';
import { analyzeImage } from './analyze';

const PATH_HELP = 'Path to the image file. Absolute, or relative to the directory the server was started in.';

// NOTE: the last paragraph is the product rule, not style advice: readings describe, the developer judges.
const DESCRIPTION = [
  'Reads an image file and returns its scopes (histogram, waveform, vectorscope) as compact JSON, under 2 KB. Works on PNG, JPEG, WebP, AVIF, GIF and TIFF; no browser needed.',
  '',
  'Reading guide:',
  '- Levels run 0-100, percent of full scale. p1 to p99 are percentiles. clipLow and clipHigh are the share of pixels at 8-bit 0 and 255; levels 0 and 100 also cover 1 and 254.',
  '- luma.bins16: share of pixels in 16 equal level ranges, dark to bright.',
  '- waveform.bands: luma p5, p50, p95 for up to 16 vertical strips, left to right.',
  '- vectorscope.neutral: share of pixels with almost no color. hue12: share of the colored pixels in 12 sectors of 30 degrees. peaks: up to 3 dominant hues; share is the part of the whole frame within the 30 degrees around each, so a wider spread of hue leaves pixels in no peak.',
  "- Hue is degrees on the CbCr plane, not HSL hue. vectorscope.targets gives the angle of each primary and secondary. sat is percent of the scope's outer ring; those six colors at full strength reach 100-119.",
  `- frame.source is the image's size as displayed (EXIF rotation applied); frame.analyzed is the size measured, at most ${ANALYSIS_MAX_WIDTH} wide. Transparent areas are read as white. An animated or multi-page file is read at its first frame only.`,
  '',
  'Report the readings and what they suggest. Do not grade the image: no scores, no pass or fail. The developer makes the call.',
].join('\n');

// Errors get the same 2 KB ceiling as readings, so a long path cannot flood the agent's context.
const MAX_ERROR_LENGTH = 2048;
const clip = (text: string) => (text.length <= MAX_ERROR_LENGTH ? text : `${text.slice(0, MAX_ERROR_LENGTH - 1)}…`);

/** An MCP server with the headless scope tool. Each call builds a fresh one, as `serveStdio` expects. */
export function createServer(): McpServer {
  const server = new McpServer({ name: 'scopes', version: pkg.version });
  server.registerTool(
    'scopes_analyze_image',
    {
      title: 'Analyze image with scopes',
      description: DESCRIPTION,
      inputSchema: z.object({ path: z.string().describe(PATH_HELP) }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ path }) => {
      try {
        return { content: [{ type: 'text', text: JSON.stringify(await analyzeImage(path)) }] };
      } catch (error) {
        // NOTE: the SDK reports a throw as a tool error too. Caught here to clip the message.
        return {
          content: [{ type: 'text', text: clip(error instanceof Error ? error.message : String(error)) }],
          isError: true,
        };
      }
    },
  );
  return server;
}
