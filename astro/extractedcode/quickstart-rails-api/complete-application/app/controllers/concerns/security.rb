require "net/http"

module Security
  extend ActiveSupport::Concern

  FUSIONAUTH_URL = "http://localhost:9011"
  CLIENT_ID = "e9fdb985-9173-4e01-9d73-ac2d60d1dc8e"

  # Fetch FusionAuth's public keys once, and again when a token uses a new key.
  JWKS_LOADER = lambda do |options|
    @jwks = nil if options[:kid_not_found]
    @jwks ||= JWT::JWK::Set.new(JSON.parse(Net::HTTP.get(URI("#{FUSIONAUTH_URL}/.well-known/jwks.json"))))
  end

  included do
    before_action :verify_jwt
  end

  private

  def verify_jwt
    token = request.authorization.to_s[/\ABearer (\S+)\z/i, 1]
    return render json: { error: "Missing bearer token in authorization header" }, status: :unauthorized unless token

    @claims = JWT.decode(token, nil, true, algorithms: ["RS256"], jwks: JWKS_LOADER,
                         iss: FUSIONAUTH_URL, verify_iss: true, aud: CLIENT_ID, verify_aud: true).first
  rescue JWT::Error => e
    render json: { error: e.message }, status: :unauthorized
  end

  def require_role(*roles)
    return if (Array(@claims["roles"]) & roles).any?

    render json: { error: "You do not have a role with permissions to do this." }, status: :forbidden
  end
end
