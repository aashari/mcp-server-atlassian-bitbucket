import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Logger } from './logger.util.js';
import { PACKAGE_NAME } from './constants.util.js';

/**
 * Get the project name from PACKAGE_NAME, stripping the scope prefix
 * e.g., "@aashari/mcp-server-atlassian-bitbucket" -> "mcp-server-atlassian-bitbucket"
 */
function getProjectName(): string {
	const name = PACKAGE_NAME.replace(/^@[^/]+\//, '');
	return name;
}

/**
 * Generate a unique filename with timestamp and random string
 * Format: <timestamp>-<random>.txt
 */
function generateFilename(): string {
	const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
	const randomStr = crypto.randomBytes(4).toString('hex');
	return `${timestamp}-${randomStr}.txt`;
}

/**
 * Make the directory private to this user: responses hold the account's own data.
 * Throws when it is a link or belongs to somebody else, so nothing is written there.
 */
function ensurePrivateDirectory(dirPath: string): void {
	fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
	const found = fs.lstatSync(dirPath);
	if (!found.isDirectory()) {
		throw new Error(`Not a directory: ${dirPath}`);
	}
	if (process.getuid && found.uid !== process.getuid()) {
		throw new Error(`Directory belongs to another user: ${dirPath}`);
	}
	if ((found.mode & 0o077) !== 0) {
		fs.chmodSync(dirPath, 0o700);
	}
}

/**
 * Save raw API response to a file in /tmp/mcp/<project-name>/
 *
 * @param url The URL that was called
 * @param method The HTTP method used
 * @param requestBody The request body (if any)
 * @param responseData The raw response data
 * @param statusCode The HTTP status code
 * @param durationMs The request duration in milliseconds
 * @returns The path to the saved file, or null if saving failed
 */
export function saveRawResponse(
	url: string,
	method: string,
	requestBody: unknown,
	responseData: unknown,
	statusCode: number,
	durationMs: number,
): string | null {
	const methodLogger = Logger.forContext(
		'utils/response.util.ts',
		'saveRawResponse',
	);

	try {
		const projectName = getProjectName();
		const dirPath = path.join('/tmp', 'mcp', projectName);
		const filename = generateFilename();
		const filePath = path.join(dirPath, filename);

		ensurePrivateDirectory(dirPath);

		// Build the content
		const content = buildResponseContent(
			url,
			method,
			requestBody,
			responseData,
			statusCode,
			durationMs,
		);

		// Write to file
		fs.writeFileSync(filePath, content, {
			encoding: 'utf8',
			mode: 0o600,
			flag: 'wx',
		});
		methodLogger.debug(`Saved raw response to: ${filePath}`);

		return filePath;
	} catch (error) {
		methodLogger.error('Failed to save raw response', error);
		return null;
	}
}

/**
 * Build the content string for the response file
 */
function buildResponseContent(
	url: string,
	method: string,
	requestBody: unknown,
	responseData: unknown,
	statusCode: number,
	durationMs: number,
): string {
	const timestamp = new Date().toISOString();
	const separator = '='.repeat(80);

	let content = `${separator}
RAW API RESPONSE LOG
${separator}

Timestamp: ${timestamp}
URL: ${url}
Method: ${method}
Status Code: ${statusCode}
Duration: ${durationMs.toFixed(2)}ms

${separator}
REQUEST BODY
${separator}
`;

	if (requestBody) {
		content +=
			typeof requestBody === 'string'
				? requestBody
				: JSON.stringify(requestBody, null, 2);
	} else {
		content += '(no request body)';
	}

	content += `

${separator}
RESPONSE DATA
${separator}
`;

	if (responseData !== undefined && responseData !== null) {
		content +=
			typeof responseData === 'string'
				? responseData
				: JSON.stringify(responseData, null, 2);
	} else {
		content += '(no response data)';
	}

	content += `
${separator}
`;

	return content;
}
