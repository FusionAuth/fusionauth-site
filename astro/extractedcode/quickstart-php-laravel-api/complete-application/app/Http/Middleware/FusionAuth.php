<?php

namespace App\Http\Middleware;

use Closure;
use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\Response;

class FusionAuth
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $token = $request->bearerToken();
        if (! $token) {
            return response()->json(['error' => 'Missing bearer token in authorization header'], 401);
        }

        $issuer = config('fusionauth.base_url');
        $jwks = Cache::remember('fusionauth-jwks', 3600, fn () => Http::get("$issuer/.well-known/jwks.json")->json());
        try {
            $claims = JWT::decode($token, JWK::parseKeySet($jwks));
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 401);
        }
        if ($claims->iss !== $issuer || $claims->aud !== config('fusionauth.client_id')) {
            return response()->json(['error' => 'Token has the wrong issuer or audience'], 401);
        }

        if (! array_intersect($claims->roles ?? [], $roles)) {
            return response()->json(['error' => 'You do not have a role with permissions to do this.'], 403);
        }
        $request->attributes->set('auth', $claims);

        return $next($request);
    }
}
