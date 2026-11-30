import { csrfScript } from "../csrf.js";

export const requestHeadersScript = `const COMMON_HEADERS = JSON.parse(__ENV.COMMON_REQUEST_HEADERS || "{}");
function abortAuthentication(reason) {
    exec.test.abort("AUTH_ABORT: " + reason);
}
function checkAuthenticationResponse(response) {
    if (response.status === 401 || response.status === 403) {
        abortAuthentication("HTTP " + response.status);
    }
}
${csrfScript}`;
