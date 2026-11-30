/**
 * 1mg fork: audit events carry the calling client (for example the MCP server), taken from the `x-tooljet-client`
 * request header, so an audit row can say whether a change came from the MCP or the ToolJet editor.
 *
 * @group platform
 */
import { of, lastValueFrom } from 'rxjs';
import { ResponseInterceptor } from '@modules/app/interceptors/response.interceptor';
import { AUDIT_LOGS_REQUEST_CONTEXT_KEY } from '@modules/app/constants';
import { MODULES } from '@modules/app/constants/modules';
import { FEATURE_KEY } from '@modules/apps/constants';

function run(headers: Record<string, string | undefined>) {
  const emit = jest.fn();
  const reflector = { get: jest.fn((key: string) => (key === 'tjModuleId' ? MODULES.APP : FEATURE_KEY.CREATE)) };
  const interceptor = new ResponseInterceptor(reflector as never, { error: jest.fn() } as never, { emit } as never);
  const request = { headers: { 'user-agent': 'ua', ...headers }, clientIp: '10.0.0.7' };
  const response = {
    statusCode: 201,
    locals: {
      [AUDIT_LOGS_REQUEST_CONTEXT_KEY]: { userId: 'u1', organizationId: 'o1', resourceId: 'r1', resourceName: 'x' },
    },
  };
  const context = {
    switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }),
    getClass: () => class {},
    getHandler: () => () => undefined,
  };
  return lastValueFrom(interceptor.intercept(context as never, { handle: () => of({}) } as never)).then(async () => {
    await new Promise((r) => setImmediate(r)); // the interceptor emits from an async tap
    return emit;
  });
}

describe('ResponseInterceptor client tagging', () => {
  it('adds the x-tooljet-client header to the audit event', async () => {
    const emit = await run({ 'x-tooljet-client': 'tooljet-ce-mcp-1mg' });
    expect(emit).toHaveBeenCalledWith(
      'auditLogEntry',
      expect.objectContaining({ client: 'tooljet-ce-mcp-1mg', userAgent: 'ua' })
    );
  });

  it('omits the client when the header is absent', async () => {
    const emit = await run({});
    expect(emit.mock.calls[0][1].client).toBeUndefined();
  });

  it('drops a header that is not a plain identifier, so it cannot inject odd characters into the log', async () => {
    const emit = await run({ 'x-tooljet-client': 'bad value\n<script>' });
    expect(emit.mock.calls[0][1].client).toBeUndefined();
  });

  it('caps the length of the client name', async () => {
    const emit = await run({ 'x-tooljet-client': 'a'.repeat(200) });
    expect(emit.mock.calls[0][1].client).toHaveLength(64);
  });
});
