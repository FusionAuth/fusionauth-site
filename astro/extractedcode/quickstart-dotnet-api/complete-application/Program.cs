using System.Collections.Concurrent;
using System.Security.Claims;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddAuthentication().AddJwtBearer(options =>
{
    options.Authority = "http://localhost:9011";
    options.Audience = "e9fdb985-9173-4e01-9d73-ac2d60d1dc8e";
    options.RequireHttpsMetadata = false;
    options.MapInboundClaims = false;
    options.TokenValidationParameters.RoleClaimType = "roles";
    options.TokenValidationParameters.ValidAlgorithms = ["RS256"];
});
builder.Services.AddAuthorization();

var app = builder.Build();
var posts = new ConcurrentDictionary<string, Post>();
posts["00000000-0000-0000-0000-000000000001"] = new Post("00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-222222222222", "Welcome to the forum.");
var noRole = Results.Json(new { error = "You do not have a role with permissions to do this." }, statusCode: 403);

app.MapGet("/read", (ClaimsPrincipal user) =>
{
    if (!user.IsInRole("free") && !user.IsInRole("premium")) return noRole;
    return Results.Ok(posts.Values);
}).RequireAuthorization();

app.MapPost("/write", (Post post, ClaimsPrincipal user) =>
{
    if (!user.IsInRole("premium")) return noRole;
    var userId = user.FindFirstValue("sub");
    if (posts.TryGetValue(post.Uuid, out var existing) && existing.UserId != userId)
        return Results.Json(new { error = "You may edit only your own posts." }, statusCode: 403);
    posts[post.Uuid] = post with { UserId = userId };
    return Results.Ok("Write successful");
}).RequireAuthorization();

app.Run("http://localhost:3000");

record Post(string Uuid, string? UserId, string Text);
