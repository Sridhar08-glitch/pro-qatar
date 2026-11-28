from accounts.models import User, Membership
from clients.models import Company
u, _ = User.objects.get_or_create(email="multi.demo@example.com", defaults={"full_name": "Multi Demo", "kind": "client"})
u.full_name = "Multi Demo"; u.set_password("Demo-Pass-2026!"); u.is_demo = True; u.save()
first = Company.objects.order_by("id").first()
second, _ = Company.objects.get_or_create(name="Second Trading W.L.L.", defaults={"name_ar": "الثانية للتجارة"})
for c in (first, second):
    Membership.objects.get_or_create(user=u, company=c, defaults={"role": "owner"})
print("ok", u.id, first.id, second.id)
