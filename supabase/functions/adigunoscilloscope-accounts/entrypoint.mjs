// This factory is the exact production entrypoint, with injectable HTTP only for isolated tests.
import core from './account-core.mjs';
import {createEdgeAccountHandler} from './edge-transport.mjs';
import {productServerEnvironment} from './provider-adapter.mjs';
export function createProductHandler(configuration){return createEdgeAccountHandler({core,env:productServerEnvironment(configuration)})}
