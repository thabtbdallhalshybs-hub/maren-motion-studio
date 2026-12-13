import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";

import { submitContact } from "@/lib/contact.functions";

export function ContactForm() {
  const send = useServerFn(submitContact);
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: (input: { name: string; email: string; project: string; website: string }) => send({ data: input }),
    onSuccess: (result) => setSent(result.ok),
  });
  const failed = mutation.isError || (mutation.isSuccess && !mutation.data.ok);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || sent) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "");
    mutation.mutate({ name: text("name"), email: text("email"), project: text("project"), website: text("website") });
  };

  return (
    <form className="mu-form" onSubmit={onSubmit}>
      <label>
        <span>Name</span>
        <input type="text" name="name" required maxLength={200} placeholder="Your name" />
      </label>
      <label>
        <span>Email</span>
        <input type="email" name="email" required maxLength={320} placeholder="you@studio.com" />
      </label>
      <label>
        <span>Project</span>
        <textarea name="project" required maxLength={5000} placeholder="What are you making?" />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="mu-trap" />
      <button type="submit" className="mu-btn mu-ui" disabled={mutation.isPending || sent}>
        {sent ? "Message sent" : mutation.isPending ? "Sending" : failed ? "Try again" : "Send message"}
      </button>
      <p className="mu-form-note" role="status">
        {failed ? "The message could not be sent. Please try again." : ""}
      </p>
    </form>
  );
}
